import { describe, expect, it } from "vitest";
import { PROJECTS, buildItems, targetCircuit, type Project, type WatchMem } from "@/data/projects";
import { Sketch, compile } from "../arduino/interpreter";
import { PyProgram } from "../micropython/interpreter";
import { blockedHoles, controllerFor } from "../bench";
import { buildProgress, containsItems } from "../projectCheck";
import { legHoles, type PlacedPart } from "../parts";
import { circuitIO, type Circuit } from "../sketchIO";
import { netOf } from "../simulate";

type Script = (ms: number, c: Circuit) => Circuit | void;

/** Run a project's sketch on its finished circuit, poking the circuit like a user would. */
function play(p: Project, ms: number, script: Script = () => {}, src = p.sketch) {
  let circuit: Circuit = { ...targetCircuit(p), powered: true, pressed: [] };
  const io = circuitIO(() => circuit, controllerFor(p.board ?? "uno"));
  const sk = p.board === "pico" ? new PyProgram(src, io) : new Sketch(src, io);
  const watch = p.steps.find((s) => s.kind === "watch");
  const mem: WatchMem = {};
  let watched = false;
  const dangers = new Set<string>();
  for (let t = 0; t <= ms; t += 20) {
    circuit = script(t, circuit) ?? circuit;
    sk.step(t * 1000, 50000);
    if (sk.error) throw sk.error;
    const sim = io.solve(sk.pins);
    for (const w of sim.warnings) if (w.level !== "info") dangers.add(w.text);
    if (watch?.kind === "watch" && watch.watch({ sim, parts: circuit.parts, pressed: circuit.pressed, serial: sk.serial }, mem)) watched = true;
  }
  return { sk, watched, dangers: [...dangers], circuit, io };
}

const setProp = (c: Circuit, type: PlacedPart["type"], props: PlacedPart["props"]): Circuit => ({
  ...c,
  parts: c.parts.map((p) => (p.type === type ? { ...p, props: { ...p.props, ...props } } : p)),
});

describe("guided projects", () => {
  it.each(PROJECTS.map((p) => [p.id, p] as const))("%s: the target circuit fits and every step checks out", (_, p) => {
    const items = buildItems(p);
    const board = p.board ?? "uno";
    const used = new Set<string>(blockedHoles(board));
    for (const it of items) {
      const holes = it.kind === "part" ? legHoles(it.part) : [it.wire.a, it.wire.b];
      for (const h of holes) {
        expect(h && netOf(h, controllerFor(board)), `${p.id}: ${h} is not a real hole or pin`).toBeTruthy();
        expect(used.has(h!), `${p.id}: hole ${h} used twice or under the board`).toBe(false);
        used.add(h!);
      }
    }
    expect(buildProgress(items, targetCircuit(p), board)).toBe(items.length);
    if (items.length) expect(buildProgress(items, { parts: [], wires: [] }, board)).toBe(0);
    if (board === "pico") expect(() => new PyProgram(p.sketch, circuitIO(() => ({ ...targetCircuit(p), powered: true, pressed: [] })))).not.toThrow();
    else expect(compile(p.sketch)).toBeNull();
  });

  it("accepts an equivalent layout, but not a backwards LED", () => {
    const p = PROJECTS.find((x) => x.id === "blink")!;
    const items = buildItems(p);
    // everything moved three columns to the right
    const moved = {
      parts: [
        { id: "a", type: "led" as const, c: 13, r: 5, rot: 0 as const, props: { color: "blue" as const } },
        { id: "b", type: "resistor" as const, c: 14, r: 2, rot: 0 as const, props: { ohms: 220 } },
      ],
      wires: [
        { id: "x", a: "uno:D13", b: "c13", color: "red" },
        { id: "y", a: "e18", b: "uno:GND-1", color: "black" },
      ],
    };
    expect(buildProgress(items, moved)).toBe(items.length);
    // LED turned round: the part step passes, the wiring step does not
    const backwards = { ...moved, parts: [{ ...moved.parts[0], c: 14, rot: 2 as const }, moved.parts[1]] };
    expect(containsItems(items, 1, backwards)).toBe(true);
    expect(buildProgress(items, backwards)).toBeLessThan(items.length);
    // wrong resistor value doesn't count
    const wrongR = { ...moved, parts: [moved.parts[0], { ...moved.parts[1], props: { ohms: 10000 } }] };
    expect(buildProgress(items, wrongR)).toBe(1);
  });

  it("blink: the LED blinks", () => {
    const r = play(PROJECTS[0], 3500);
    expect(r.watched).toBe(true);
    expect(r.dangers).toEqual([]);
  });

  it("button: the LED follows the button", () => {
    const p = PROJECTS.find((x) => x.id === "button")!;
    const r = play(p, 1500, (t, c) => {
      if (t === 400) return { ...c, pressed: ["b1"] };
      if (t === 900) return { ...c, pressed: [] };
    });
    expect(r.watched).toBe(true);
    expect(r.dangers).toEqual([]);
  });

  it("dimmer: the knob changes the brightness and the Serial Monitor shows it", () => {
    const p = PROJECTS.find((x) => x.id === "dimmer")!;
    const r = play(p, 1500, (t, c) => {
      if (t === 500) return setProp(c, "pot", { pos: 0.05 });
      if (t === 1000) return setProp(c, "pot", { pos: 0.95 });
    });
    expect(r.watched).toBe(true);
    expect(r.dangers).toEqual([]);
    expect(r.sk.serial.at(-1)).toMatch(/^Knob: 9\d\d {2}brightness: 2[34]\d$/);
  });

  it("night light: dark turns the LED on, bright turns it off", () => {
    const p = PROJECTS.find((x) => x.id === "nightlight")!;
    const r = play(p, 1500, (t, c) => {
      if (t === 400) return setProp(c, "ldr", { light: 0.1 });
      if (t === 900) return setProp(c, "ldr", { light: 1 });
    });
    expect(r.watched).toBe(true);
    expect(r.dangers).toEqual([]);
  });

  it("distance: prints the distance in cm", () => {
    const p = PROJECTS.find((x) => x.id === "distance")!;
    const r = play(p, 1500, (t, c) => {
      if (t === 700) return setProp(c, "hcsr04", { distance: 120 });
    });
    expect(r.sk.serial[0]).toBe("Distance: 30.00 cm");
    expect(r.sk.serial.at(-1)).toBe("Distance: 120.00 cm");
    expect(r.watched).toBe(true);
    expect(r.dangers).toEqual([]);
  });

  it("motor: spins and stops without hurting the pin", () => {
    const p = PROJECTS.find((x) => x.id === "motor")!;
    const r = play(p, 4500);
    expect(r.watched).toBe(true);
    expect(r.dangers).toEqual([]);
    const pin = r.io.solve({ D9: { mode: "output", high: true } }).pins.D9;
    expect(Math.abs(pin.current)).toBeLessThan(0.02);
  });

  it("servo: sweeps end to end", () => {
    const p = PROJECTS.find((x) => x.id === "servo")!;
    const r = play(p, 6000);
    expect(r.watched).toBe(true);
    expect(r.dangers).toEqual([]);
  });
});

describe("Pico projects", () => {
  const pico = (id: string) => PROJECTS.find((x) => x.id === id)!;

  it("pico-blink: the board LED blinks", () => {
    const r = play(pico("pico-blink"), 2500);
    expect(r.watched).toBe(true);
    expect(r.dangers).toEqual([]);
  });

  it("pico-button: the LED follows the button", () => {
    const r = play(pico("pico-button"), 1500, (t, c) => {
      if (t === 400) return { ...c, pressed: ["b1"] };
      if (t === 900) return { ...c, pressed: [] };
    });
    expect(r.watched).toBe(true);
    expect(r.dangers).toEqual([]);
  });

  it("pico-button: without the pull-up the pin floats and the check warns", () => {
    const p = pico("pico-button");
    const r = play(p, 300, undefined, p.sketch.replace(", Pin.PULL_UP", ""));
    const sim = r.io.solve(r.sk.pins);
    expect(sim.pins.GP14.digital).toBe("floating");
    expect(sim.warnings.some((w) => /GP14 is floating/.test(w.text))).toBe(true);
  });

  it("pico-fade: the LED fades up and down", () => {
    const r = play(pico("pico-fade"), 2000);
    expect(r.watched).toBe(true);
    expect(r.dangers).toEqual([]);
  });

  it("pico-knob: read_u16 follows the knob", () => {
    const r = play(pico("pico-knob"), 2000, (t, c) => {
      if (t === 500) return setProp(c, "pot", { pos: 0.1 });
      if (t === 1200) return setProp(c, "pot", { pos: 0.9 });
    });
    expect(r.watched).toBe(true);
    expect(r.dangers).toEqual([]);
    expect(r.sk.serial.at(-1)).toMatch(/^Knob: \d+   volts: \d\.\d+$/);
  });

  it("accepts another GND pin, but not a wire to the wrong GPIO", () => {
    const p = pico("pico-fade");
    const items = buildItems(p);
    const t = targetCircuit(p);
    // pin 13 (column 13) is GND too
    const otherGnd = { ...t, wires: [{ ...t.wires[0], b: "i13" }] };
    expect(buildProgress(items, otherGnd, "pico")).toBe(items.length);
    // the LED moved next to GP14 (column 19) instead of GP15
    const wrongPin = { ...t, parts: t.parts.map((x) => (x.type === "led" ? { ...x, c: 19, r: -6 } : x)) };
    expect(buildProgress(items, wrongPin, "pico")).toBe(0);
  });
});
