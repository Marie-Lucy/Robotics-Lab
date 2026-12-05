/**
 * Turns what is on the bench (Uno pin settings, breadboard parts, jumper
 * wires) into a netlist, solves it, and explains the result for beginners.
 *
 * The board running the code is a Controller profile: the Uno by default,
 * or a Raspberry Pi Pico plugged into the breadboard.
 *
 * PWM pins switch between 0 V and the logic voltage. The circuit is solved for each
 * combination of HIGH/LOW and averaged by duty cycle, so an LED on a 25 %
 * PWM pin gets 25 % of its full current on average, as in real life.
 */
import { bbHole } from "./breadboard";
import {
  LED_I_MAX,
  LED_I_NOMINAL,
  LED_MODEL,
  PART_DEFS,
  echoMicros,
  formatOhms,
  ldrOhms,
  legHoles,
  type PlacedPart,
} from "./parts";
import { solve, type Elem, type Solution } from "./mna";
import type { Controller } from "./controller";
import { UNO, servoPulseMicros, type PinCtl } from "./uno";

export type Wire = { id: string; a: string; b: string; color: string };

export type SimInput = {
  parts: PlacedPart[];
  wires: Wire[];
  pins: Record<string, PinCtl>;
  powered: boolean;
  /** Ids of buttons being held down. */
  pressed: string[];
  /** The board running the code (default: the Uno). */
  controller?: Controller;
};

export type Warning = { level: "danger" | "warn" | "info"; text: string; partId?: string; pinId?: string };

export type PartResult = {
  /** Average current through the part (leg 1 → leg 2; collector current for a transistor), A. */
  current: number;
  /** Largest current while running (PWM HIGH phase), A. */
  peak: number;
  /** Average voltage across the part, V. */
  voltage: number;
  /** LED: 0…1.5 (1 = 20 mA). */
  brightness?: number;
  /** Motor: 0…1 of full speed. */
  speed?: number;
  /** Servo: target angle, when it is powered and receiving a signal. */
  angle?: number;
  /** Ultrasonic sensor: the reading, when wired up. */
  echo?: { cm: number; micros: number; trig: string; pin: string };
  /** Short status line for the inspector. */
  status: string;
};

export type PinResult = {
  voltage: number;
  /** Peak current out of the pin, A (negative = into the pin). */
  current: number;
  digital: "HIGH" | "LOW" | "floating" | "between";
  analog?: number;
  connected: boolean;
};

export type SimResult = {
  parts: Record<string, PartResult>;
  pins: Record<string, PinResult>;
  /** Average current along each wire (a → b) and part (leg 1 → leg 2), A. */
  flow: Record<string, number>;
  warnings: Warning[];
  fault: "short" | null;
  /** Total current drawn from the USB 5 V supply, A. */
  supply: number;
  /** Why the board is switched off, when a pin on the bench holds it off. */
  off?: string;
};

const WIRE_R = 0.01;

/** Net key for a hole: a breadboard strip or a board header pin net. */
export function netOf(hole: string, ctrl: Controller = UNO): string | null {
  const own = ctrl.holeNet(hole);
  if (own) return own;
  const h = bbHole(hole);
  return h ? `bb:${h.strip}` : null;
}

class Nets {
  private parent = new Map<string, string>();
  find(k: string): string {
    let p = this.parent.get(k) ?? k;
    if (p !== k) {
      p = this.find(p);
      this.parent.set(k, p);
    }
    return p;
  }
  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

const mA = (i: number) => `${Math.round(Math.abs(i) * 1000)} mA`;

export function simulate(input: SimInput): SimResult {
  const { parts, wires, pins } = input;
  const ctrl = input.controller ?? UNO;
  const netOfC = (h: string) => netOf(h, ctrl);
  const pressed = new Set(input.pressed);
  const nets = new Nets();
  const legNets = new Map<string, (string | null)[]>();
  for (const [a, b] of ctrl.joins) nets.union(a, b);

  for (const p of parts) {
    const holes = legHoles(p);
    legNets.set(p.id, holes.map((h) => (h ? netOfC(h) : null)));
  }
  // a pushbutton's two left legs are always joined, and so are its two right legs
  for (const p of parts) {
    if (p.type !== "button") continue;
    const n = legNets.get(p.id)!;
    if (n[0] && n[2]) nets.union(n[0], n[2]);
    if (n[1] && n[3]) nets.union(n[1], n[3]);
  }

  // a pin held to GND by a wire can switch the whole board off
  const wireNets = new Nets();
  for (const [a, b] of ctrl.joins) wireNets.union(a, b);
  for (const w of wires) {
    const a = netOfC(w.a);
    const b = netOfC(w.b);
    if (a && b) wireNets.union(a, b);
  }
  const off = input.powered ? (ctrl.heldOff?.((a, b) => wireNets.find(a) === wireNets.find(b)) ?? null) : null;
  const powered = input.powered && !off;

  // number the nets; the board's GND is node 0
  const index = new Map<string, number>();
  let count = 1;
  index.set(nets.find(ctrl.gnd), 0);
  const node = (k: string | null) => {
    if (!k) return -1;
    const r = nets.find(k);
    let i = index.get(r);
    if (i === undefined) {
      i = count++;
      index.set(r, i);
    }
    return i;
  };
  const fresh = () => count++;

  // logical connectivity (strips + wires), for "is this leg wired to that pin?"
  const logic = new Nets();
  const legKeys = (id: string) => legNets.get(id)!.map((k) => (k ? nets.find(k) : null));
  for (const w of wires) {
    const a = netOfC(w.a);
    const b = netOfC(w.b);
    if (a && b) logic.union(nets.find(a), nets.find(b));
  }
  const wiredTo = (legKey: string | null, pin: string) => !!legKey && logic.find(legKey) === logic.find(nets.find(ctrl.pinNet(pin)));

  // every board net gets its node now, so the per-run extra nodes never collide with them
  const GPIO = ctrl.gpio;
  for (const pin of GPIO) node(ctrl.pinNet(pin));

  // a pin counts as connected when a wire or a part leg reaches its net
  const touched = new Set<string>();
  for (const w of wires) for (const h of [w.a, w.b]) {
    const k = netOfC(h);
    if (k) touched.add(nets.find(k));
  }
  for (const ks of legNets.values()) for (const k of ks) if (k) touched.add(nets.find(k));
  const connected = new Set(GPIO.filter((pin) => touched.has(nets.find(ctrl.pinNet(pin)))));

  // --- static elements ---
  const base: Elem[] = [];
  if (powered) base.push(...ctrl.power(node, fresh));
  for (const w of wires) {
    const a = node(netOfC(w.a));
    const b = node(netOfC(w.b));
    if (a >= 0 && b >= 0) base.push({ kind: "R", id: `wire:${w.id}`, a, b, r: WIRE_R });
  }
  const sameNet: string[] = [];
  for (const p of parts) {
    const n = legNets.get(p.id)!.map(node);
    if (n.some((x) => x < 0)) continue;
    const two = n.length === 2 || p.type === "diode";
    if (two && n[0] === n[1]) sameNet.push(p.id);
    switch (p.type) {
      case "led": {
        const m = LED_MODEL[p.props.color ?? "red"];
        base.push({ kind: "D", id: p.id, a: n[0], k: n[1], vf: m.vf0, rs: m.rs });
        break;
      }
      case "resistor":
        base.push({ kind: "R", id: p.id, a: n[0], b: n[1], r: p.props.ohms ?? 220 });
        break;
      case "ldr":
        base.push({ kind: "R", id: p.id, a: n[0], b: n[1], r: ldrOhms(p.props.light ?? 0.6) });
        break;
      case "pot": {
        const pos = Math.min(1, Math.max(0, p.props.pos ?? 0.5));
        base.push({ kind: "R", id: `${p.id}:1`, a: n[0], b: n[1], r: 2 + 10_000 * pos });
        base.push({ kind: "R", id: `${p.id}:2`, a: n[1], b: n[2], r: 2 + 10_000 * (1 - pos) });
        break;
      }
      case "button":
        if (pressed.has(p.id)) base.push({ kind: "R", id: p.id, a: n[0], b: n[1], r: 0.05 });
        break;
      case "motor":
        base.push({ kind: "R", id: p.id, a: n[0], b: n[1], r: 33 });
        break;
      case "diode":
        base.push({ kind: "D", id: p.id, a: n[0], k: n[1], vf: 0.65, rs: 0.2 });
        break;
      case "transistor":
        base.push({ kind: "Q", id: p.id, e: n[0], b: n[1], c: n[2], beta: 150 });
        break;
      case "servo":
        // idle electronics; the signal input is high impedance
        base.push({ kind: "R", id: `${p.id}:load`, a: n[1], b: n[0], r: 500 });
        break;
      case "hcsr04":
        base.push({ kind: "R", id: `${p.id}:load`, a: n[0], b: n[3], r: 333 });
        break;
    }
  }

  // --- GPIO pins ---
  type Drive = { pin: string; duty: number };
  const pwm: Drive[] = [];
  const pinElems = (state: Map<string, boolean>): Elem[] => {
    const out: Elem[] = [];
    if (!powered) return out;
    let vcc = -1;
    const rail = () => {
      if (vcc < 0) {
        vcc = fresh();
        out.push({ kind: "V", id: "pin:vcc", p: vcc, n: 0, v: ctrl.vcc });
      }
      return vcc;
    };
    for (const pin of GPIO) {
      const ctl = pins[pin] ?? { mode: "input" };
      const n = node(ctrl.pinNet(pin));
      if (ctl.mode === "input") out.push({ kind: "R", id: `pin:${pin}:in`, a: n, b: 0, r: 1e8 });
      else if (ctl.mode === "pullup") out.push({ kind: "R", id: `pin:${pin}:pullup`, a: rail(), b: n, r: ctrl.pullUpR });
      else if (ctl.mode === "pulldown")
        out.push({ kind: "R", id: `pin:${pin}:pulldown`, a: n, b: 0, r: Number.isFinite(ctrl.pullDownR) ? ctrl.pullDownR : 1e8 });
      else {
        const high = ctl.mode === "output" ? ctl.high : state.get(pin) ?? false;
        const k = fresh();
        out.push({ kind: "V", id: `pin:${pin}:src`, p: k, n: 0, v: high ? ctrl.vcc : 0 }, { kind: "R", id: `pin:${pin}`, a: k, b: n, r: ctrl.pinROut });
      }
    }
    return out;
  };
  if (powered)
    for (const pin of GPIO) {
      const ctl = pins[pin];
      if (ctl?.mode === "pwm") pwm.push({ pin, duty: Math.min(1, Math.max(0, ctl.duty)) });
      if (ctl?.mode === "servo") pwm.push({ pin, duty: ctl.duty ?? servoPulseMicros(ctl.angle) / 20_000 });
    }

  // --- solve every PWM combination (pins fully on or off skip the split) ---
  const split = pwm.filter((d) => d.duty > 0 && d.duty < 1).slice(0, 5);
  const fixed = new Map(pwm.map((d) => [d.pin, d.duty >= 1]));
  const runs: { w: number; sol: Solution; elems: Elem[] }[] = [];
  const nodesBefore = count;
  for (let mask = 0; mask < 1 << split.length; mask++) {
    let w = 1;
    const st = new Map(fixed);
    split.forEach((d, k) => {
      const hi = (mask >> k) & 1;
      st.set(d.pin, !!hi);
      w *= hi ? d.duty : 1 - d.duty;
    });
    count = nodesBefore;
    const elems = [...base, ...pinElems(st)];
    runs.push({ w, sol: solve(count, elems, runs[0]?.sol.states), elems });
  }
  // second pass for ultrasonic sensors: a powered sensor drives Echo LOW between pings
  const echoes = parts.filter((p) => p.type === "hcsr04" && legNets.get(p.id)!.every((k) => k));
  if (echoes.length) {
    for (const run of runs) {
      const extra: Elem[] = [];
      let c2 = count;
      for (const p of echoes) {
        const n = legNets.get(p.id)!.map(node);
        if (run.sol.v[n[0]] - run.sol.v[n[3]] > 4.5) {
          const k = c2++;
          extra.push({ kind: "V", id: `${p.id}:echo:src`, p: k, n: n[3], v: 0 }, { kind: "R", id: `${p.id}:echo`, a: k, b: n[2], r: 100 });
        }
      }
      if (extra.length) {
        run.elems = [...run.elems, ...extra];
        run.sol = solve(c2, run.elems, run.sol.states);
      }
    }
  }

  const avg = (f: (s: Solution) => number) => runs.reduce((s, r) => s + r.w * f(r.sol), 0);
  const peak = (f: (s: Solution) => number) => runs.reduce((m, r) => (r.w > 0 && Math.abs(f(r.sol)) > Math.abs(m) ? f(r.sol) : m), 0);
  const I = (id: string) => (s: Solution) => s.i.get(id) ?? 0;
  const V = (n: number) => (s: Solution) => (n >= 0 ? s.v[n] ?? 0 : 0);

  const warnings: Warning[] = [];
  if (off) warnings.push({ level: "info", text: off });
  const drawn = (id: string) => (powered ? Math.max(...runs.map((r) => r.sol.i.get(id) ?? 0)) : 0);
  const supply = drawn(ctrl.supplies[0].id);
  const shorted = ctrl.supplies.map((s) => drawn(s.id)).find((i, k) => i > ctrl.supplies[k].shortAt);
  const fault = shorted !== undefined ? "short" : null;
  if (shorted !== undefined) warnings.push({ level: "danger", text: ctrl.shortText(shorted > 5 ? "several amps" : mA(shorted)) });
  const on = !fault;

  // --- which nets have a real path to a voltage (for floating inputs) ---
  const sol0 = runs[0].sol;
  const adj = new Map<number, number[]>();
  const link = (a: number, b: number) => {
    if (a < 0 || b < 0) return;
    (adj.get(a) ?? adj.set(a, []).get(a)!).push(b);
    (adj.get(b) ?? adj.set(b, []).get(b)!).push(a);
  };
  for (const e of runs[0].elems) {
    if (e.kind === "R" && e.r <= 1e7) link(e.a, e.b);
    else if (e.kind === "V") link(e.p, e.n);
    else if (e.kind === "D" && sol0.states.get(e.id) === "on") link(e.a, e.k);
    else if (e.kind === "Q" && sol0.states.get(e.id) !== "off") {
      link(e.c, e.e);
      link(e.b, e.e);
    }
  }
  const anchored = new Set<number>([0]);
  const queue = [0];
  while (queue.length) for (const m of adj.get(queue.shift()!) ?? []) if (!anchored.has(m) && anchored.add(m)) queue.push(m);

  // --- pins ---
  const pinRes: Record<string, PinResult> = {};
  let total = 0;
  for (const pin of GPIO) {
    const n = node(ctrl.pinNet(pin));
    const ctl = pins[pin] ?? { mode: "input" };
    const v = on ? avg(V(n)) : 0;
    const drive = ctl.mode === "output" || ctl.mode === "pwm" || ctl.mode === "servo";
    const cur = on && drive ? peak(I(`pin:${pin}`)) : 0;
    const floating = !anchored.has(n);
    pinRes[pin] = {
      voltage: v,
      current: cur,
      digital: !powered || fault ? "LOW" : floating ? "floating" : v >= ctrl.vIH ? "HIGH" : v <= ctrl.vIL ? "LOW" : "between",
      analog: ctrl.analog(pin, v),
      connected: connected.has(pin),
    };
    if (!on) continue;
    if (cur > 0) total += cur;
    const vMax = on ? Math.max(...runs.filter((r) => r.w > 0).map((r) => V(n)(r.sol))) : 0;
    if (vMax > ctrl.pinVMax) warnings.push({ level: "danger", pinId: pin, text: ctrl.overVoltText(pin, `${vMax.toFixed(1)} V`) });
    if (Math.abs(cur) > ctrl.pinIMax) {
      const motor = parts.some((p) => p.type === "motor" && Math.abs(peak(I(p.id))) > ctrl.pinISafe);
      warnings.push({ level: "danger", pinId: pin, text: ctrl.pinOverText(pin, mA(cur), motor) });
    } else if (Math.abs(cur) > ctrl.pinISafe + 0.001) warnings.push({ level: "warn", pinId: pin, text: ctrl.pinWarnText(pin, mA(cur)) });
    if (ctl.mode === "input" && connected.has(pin) && floating) warnings.push({ level: "info", pinId: pin, text: ctrl.floatText(pin) });
  }
  if (on && ctrl.totalIMax && ctrl.totalText && total > ctrl.totalIMax) warnings.push({ level: "danger", text: ctrl.totalText(mA(total)) });
  if (on && powered)
    for (const s of ctrl.supplies) if (s.warnAt !== undefined && s.warnText && drawn(s.id) > s.warnAt) warnings.push({ level: "warn", text: s.warnText });

  // --- parts ---
  const res: Record<string, PartResult> = {};
  const flow: Record<string, number> = {};
  for (const w of wires) flow[w.id] = on ? avg(I(`wire:${w.id}`)) : 0;

  for (const p of parts) {
    const def = PART_DEFS[p.type];
    const n = legNets.get(p.id)!.map(node);
    const across = (a: number, b: number) => (on ? avg((s) => V(n[a])(s) - V(n[b])(s)) : 0);
    let current = on ? avg(I(p.id)) : 0;
    const pk = on ? peak(I(p.id)) : 0;
    const r: PartResult = { current, peak: pk, voltage: across(0, 1), status: "" };
    if (sameNet.includes(p.id)) {
      warnings.push({
        level: "info",
        partId: p.id,
        text: `Both legs of the ${def.short.toLowerCase()} are in the same connected strip, so current skips it. Move one leg to another column.`,
      });
    }
    switch (p.type) {
      case "led": {
        const color = LED_MODEL[p.props.color ?? "red"].label.toLowerCase();
        r.brightness = Math.min(1.5, Math.max(0, current) / LED_I_NOMINAL);
        r.status = current > 0.0005 ? `On, ${mA(current)}` : "Off";
        if (pk > LED_I_MAX) {
          warnings.push({
            level: "danger",
            partId: p.id,
            text: `This would burn out your ${color} LED: ${mA(pk)} flows, and it can take about 30 mA at most. Add a 220 Ω resistor in series.`,
          });
          r.status = `Too much current: ${mA(pk)}`;
        } else if (on && across(1, 0) > 1) {
          warnings.push({
            level: "info",
            partId: p.id,
            text: `The ${color} LED is in backwards, so no current can flow. Turn it around: the long leg (+) goes towards 5V or the pin.`,
          });
          r.status = "Backwards";
        }
        break;
      }
      case "resistor": {
        const ohms = p.props.ohms ?? 220;
        const watts = on ? avg((s) => (s.i.get(p.id) ?? 0) ** 2 * ohms) : 0;
        r.status = `${formatOhms(ohms)}, ${r.voltage.toFixed(2)} V across, ${mA(current)}`;
        if (watts > 0.25)
          warnings.push({
            level: "warn",
            partId: p.id,
            text: `The ${formatOhms(ohms)} resistor turns ${watts.toFixed(2)} W into heat, more than the 0.25 W it is made for. It would get very hot.`,
          });
        break;
      }
      case "ldr":
        r.status = `${formatOhms(ldrOhms(p.props.light ?? 0.6))} at this light level`;
        break;
      case "pot": {
        current = on ? avg(I(`${p.id}:1`)) : 0;
        r.current = current;
        r.peak = on ? peak(I(`${p.id}:1`)) : 0;
        r.voltage = across(1, 2);
        const wiper = on ? avg(V(n[1])) : 0;
        r.status = `Wiper at ${wiper.toFixed(2)} V`;
        flow[`${p.id}:1`] = current;
        flow[`${p.id}:2`] = on ? avg(I(`${p.id}:2`)) : 0;
        break;
      }
      case "button":
        r.status = pressed.has(p.id) ? "Pressed: left and right are joined" : "Not pressed";
        break;
      case "motor": {
        r.speed = Math.min(1, Math.max(0, Math.abs(r.voltage) / 5));
        r.status = r.speed > 0.05 ? `Spinning, ${mA(current)}` : "Stopped";
        if (Math.abs(current) > 0.02) {
          const root = (k: string | null) => (k ? logic.find(k) : null);
          const mk = legKeys(p.id).map(root);
          const hasDiode = parts.some((d) => {
            if (d.type !== "diode") return false;
            const dk = legKeys(d.id).map(root);
            return dk[0] !== dk[1] && dk.includes(mk[0]) && dk.includes(mk[1]);
          });
          if (!hasDiode)
            warnings.push({
              level: "info",
              partId: p.id,
              text: "Add a diode across the motor (stripe towards +). When a motor switches off it kicks back a voltage spike that can damage the transistor.",
            });
        }
        break;
      }
      case "transistor": {
        const st = sol0.states.get(p.id);
        r.voltage = across(2, 0);
        r.status = !on || st === "off" ? "Off: no base current" : st === "sat" ? `Fully on (switch closed), ${mA(current)}` : `Partly on, ${mA(current)}`;
        break;
      }
      case "diode":
        r.status = current > 0.0005 ? `Conducting, ${mA(current)}` : "Blocking";
        break;
      case "servo": {
        const supplyV = across(1, 0);
        const sig = Object.entries(pins).find(([pin, c]) => c.mode === "servo" && wiredTo(legKeys(p.id)[2], pin));
        if (!on || supplyV < 4) r.status = `No power: connect brown to GND and red to ${ctrl.fiveVoltName}`;
        else if (!sig) r.status = "Powered, waiting for a signal from a pin set to Servo";
        else {
          r.angle = (sig[1] as { angle: number }).angle;
          r.status = `Turning to ${Math.round(r.angle)}° (${Math.round(servoPulseMicros(r.angle))} µs pulses)`;
        }
        r.current = on ? avg(I(`${p.id}:load`)) : 0;
        break;
      }
      case "hcsr04": {
        const supplyV = across(0, 3);
        r.current = on ? avg(I(`${p.id}:load`)) : 0;
        const k = legKeys(p.id);
        const trig = GPIO.find((pin) => wiredTo(k[1], pin) && (pins[pin]?.mode === "output" || pins[pin]?.mode === "pwm"));
        const echo = GPIO.find((pin) => wiredTo(k[2], pin) && (pins[pin]?.mode ?? "input") === "input");
        if (!on || supplyV < 4.5) r.status = `No power: connect VCC to ${ctrl.fiveVoltName} and GND to GND`;
        else if (!trig || !echo) r.status = "Powered. Wire Trig to an output pin and Echo to an input pin";
        else {
          const cm = p.props.distance ?? 30;
          r.echo = { cm, micros: echoMicros(cm), trig, pin: echo };
          r.status = `Measuring ${cm} cm (echo pulse ${r.echo.micros} µs on ${echo})`;
        }
        break;
      }
    }
    if (p.type !== "pot" && p.type !== "servo" && p.type !== "hcsr04") flow[p.id] = current;
    res[p.id] = r;
  }

  return { parts: res, pins: pinRes, flow, warnings, fault, supply, ...(off ? { off } : {}) };
}
