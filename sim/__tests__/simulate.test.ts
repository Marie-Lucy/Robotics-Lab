import { describe, expect, it } from "vitest";
import { simulate, type SimInput, type Wire } from "../simulate";
import type { PlacedPart, PartType, PartProps } from "../parts";
import { legHoles } from "../parts";
import { BB_HOLES, stripMates, nearestHole, holeXY } from "../breadboard";
import { solve } from "../mna";
import type { PinCtl } from "../uno";

let n = 0;
const part = (type: PartType, c: number, r: number, props: PartProps = {}, rot: 0 | 1 | 2 | 3 = 0): PlacedPart => ({ id: `${type}${n++}`, type, c, r, rot, props });
const wire = (a: string, b: string): Wire => ({ id: `w${n++}`, a, b, color: "red" });
const run = (parts: PlacedPart[], wires: Wire[], pins: Record<string, PinCtl> = {}, pressed: string[] = []) =>
  simulate({ parts, wires, pins, powered: true, pressed } as SimInput);
const R_A = 5; // row a
const R_C = 3; // row c
const R_E = 1; // row e

describe("breadboard", () => {
  it("has 400 tie points", () => expect(BB_HOLES.length).toBe(400));
  it("joins 5 holes per half column and 25 per rail", () => {
    expect(stripMates("a7").map((h) => h.id).sort()).toEqual(["a7", "b7", "c7", "d7", "e7"]);
    expect(stripMates("f7").map((h) => h.id)).toContain("j7");
    expect(stripMates("T+1")).toHaveLength(25);
  });
  it("finds the nearest hole", () => {
    const p = holeXY(12, 3);
    expect(nearestHole(p.x + 0.4, p.y - 0.3)?.id).toBe("c12");
  });
  it("rotates legs", () => {
    expect(legHoles({ type: "resistor", c: 5, r: R_A, rot: 0 })).toEqual(["a5", "a9"]);
    expect(legHoles({ type: "led", c: 5, r: R_A, rot: 3 })).toEqual(["a5", "b5"]);
  });
});

describe("solver", () => {
  it("divides a voltage", () => {
    const s = solve(3, [
      { kind: "V", id: "v", p: 1, n: 0, v: 10 },
      { kind: "R", id: "r1", a: 1, b: 2, r: 1000 },
      { kind: "R", id: "r2", a: 2, b: 0, r: 3000 },
    ]);
    expect(s.v[2]).toBeCloseTo(7.5, 6);
    expect(s.i.get("v")).toBeCloseTo(0.0025, 6);
  });
});

/** D13 → e10, LED a10/a11, resistor c11–c15, e15 → GND. */
function blink(ohms: number | null, pins: Record<string, PinCtl> = { D13: { mode: "output", high: true } }) {
  const led = part("led", 10, R_A, { color: "red" });
  const parts = [led];
  const wires = [wire("uno:D13", "e10")];
  if (ohms) {
    parts.push(part("resistor", 11, R_C, { ohms }));
    wires.push(wire("e15", "uno:GND-1"));
  } else wires.push(wire("e11", "uno:GND-1"));
  return { r: run(parts, wires, pins), led };
}

describe("LED circuits", () => {
  it("lights an LED through 220 Ω at about 12.5 mA", () => {
    const { r, led } = blink(220);
    // (5 − 1.8 V) / (25 Ω pin + 220 Ω + 10 Ω LED) ≈ 12.5 mA
    expect(r.parts[led.id].current).toBeCloseTo(3.2 / 255, 4);
    expect(r.warnings.filter((w) => w.level === "danger")).toHaveLength(0);
    expect(r.pins.D13.current).toBeCloseTo(3.2 / 255, 4);
  });
  it("warns that an LED with no resistor burns out", () => {
    const { r } = blink(null);
    expect(r.warnings.some((w) => /burn out your red LED/.test(w.text) && /220 Ω/.test(w.text))).toBe(true);
    expect(r.warnings.some((w) => w.pinId === "D13" && w.level === "danger")).toBe(true);
  });
  it("is off when the pin is LOW", () => {
    const { r, led } = blink(220, { D13: { mode: "output", high: false } });
    expect(r.parts[led.id].current).toBeCloseTo(0, 6);
  });
  it("averages PWM", () => {
    const pins = { D13: { mode: "pwm", duty: 0.25 } as PinCtl };
    const { r, led } = blink(220, pins);
    expect(r.parts[led.id].current).toBeCloseTo((0.25 * 3.2) / 255, 4);
    expect(r.parts[led.id].peak).toBeCloseTo(3.2 / 255, 4);
  });
  it("explains a backwards LED", () => {
    const led = part("led", 10, R_A, { color: "red" }, 2); // anode a10, cathode a9
    const r = run([led, part("resistor", 10, R_C, { ohms: 220 })], [wire("uno:5V", "e9"), wire("e14", "uno:GND-1")]); // + to the cathode
    expect(r.parts[led.id].current).toBeLessThan(1e-6);
    expect(r.warnings.some((w) => /backwards/.test(w.text))).toBe(true);
  });
  it("blue needs more voltage than red", () => {
    const red = blink(220).r;
    const led = part("led", 10, R_A, { color: "blue" });
    const blue = run([led, part("resistor", 11, R_C, { ohms: 220 })], [wire("uno:5V", "e10"), wire("e15", "uno:GND-2")]);
    expect(blue.parts[led.id].current).toBeLessThan(Object.values(red.parts)[0].current);
    expect(blue.parts[led.id].current).toBeGreaterThan(0.007);
  });
});

describe("faults", () => {
  it("detects a short from 5V to GND", () => {
    const r = run([], [wire("uno:5V", "T+1"), wire("T+5", "uno:GND-1")]);
    expect(r.fault).toBe("short");
    expect(r.warnings[0].level).toBe("danger");
  });
  it("flags a part with both legs in one strip", () => {
    const res = part("resistor", 4, R_A, { ohms: 220 }, 3); // a4 and e4: same strip
    const r = run([res], []);
    expect(r.warnings.some((w) => /same connected strip/.test(w.text))).toBe(true);
  });
});

describe("inputs", () => {
  // button across the gap at e20/f20 and e22/f22; 5V to the left pair, D2 + 10 kΩ pull-down on the right
  const setup = (pulldown: boolean) => {
    const b = part("button", 20, R_E);
    const parts = [b];
    const wires = [wire("uno:5V", "a20"), wire("uno:D2", "a22")];
    if (pulldown) {
      parts.push(part("resistor", 22, -4, { ohms: 10000 })); // h22–h26
      wires.push(wire("j26", "uno:GND-1"));
    }
    return { b, parts, wires };
  };
  it("reads LOW, then HIGH when pressed", () => {
    const { b, parts, wires } = setup(true);
    expect(run(parts, wires).pins.D2.digital).toBe("LOW");
    expect(run(parts, wires, {}, [b.id]).pins.D2.digital).toBe("HIGH");
  });
  it("calls an unpulled input floating", () => {
    const { parts, wires } = setup(false);
    const r = run(parts, wires);
    expect(r.pins.D2.digital).toBe("floating");
    expect(r.warnings.some((w) => /floating/.test(w.text))).toBe(true);
  });
  it("INPUT_PULLUP reads HIGH, pressing to GND reads LOW", () => {
    const b = part("button", 20, R_E);
    const wires = [wire("uno:GND-1", "a20"), wire("uno:D2", "a22")];
    const pins = { D2: { mode: "pullup" } as PinCtl };
    expect(run([b], wires, pins).pins.D2.digital).toBe("HIGH");
    expect(run([b], wires, pins, [b.id]).pins.D2.digital).toBe("LOW");
  });
  it("reads a potentiometer on A0", () => {
    const pot = part("pot", 5, R_A, { pos: 0.25 }); // legs a5, a7 (wiper), a9
    const r = run([pot], [wire("uno:GND-1", "e5"), wire("uno:A0", "e7"), wire("uno:5V", "e9")]);
    // wiper 1/4 of the way from GND: 1.25 V → 1.25 × 1024 / 5 = 256
    expect(r.pins.A0.voltage).toBeCloseTo(1.25, 2);
    expect(r.pins.A0.analog).toBe(256);
  });
  it("reads a photoresistor divider", () => {
    const ldr = part("ldr", 5, R_A, { light: 1 }); // 10 kΩ in bright light
    const fixed = part("resistor", 7, R_C, { ohms: 10000 }); // c7–c11
    const r = run([ldr, fixed], [wire("uno:5V", "e5"), wire("uno:A1", "e7"), wire("e11", "uno:GND-1")]);
    expect(r.pins.A1.voltage).toBeCloseTo(2.5, 2);
  });
});

describe("motor", () => {
  it("runs through a saturated transistor and asks for a flyback diode", () => {
    const q = part("transistor", 10, R_A); // E a10, B a11, C a12
    const base = part("resistor", 11, R_C, { ohms: 1000 }); // c11–c15
    const m = part("motor", 12, -2); // f12 and f14
    const r = run(
      [q, base, m],
      [wire("uno:D9", "e15"), wire("e10", "uno:GND-1"), wire("e12", "f12"), wire("uno:5V", "j14")],
      { D9: { mode: "output", high: true } },
    );
    // motor sees 5 − 0.2 V; 4.8 V / 33 Ω ≈ 145 mA, current flows 5V (f14) → collector (f12), so leg1→leg2 is negative
    expect(Math.abs(r.parts[m.id].current)).toBeCloseTo(4.8 / 33, 2);
    expect(r.parts[q.id].status).toMatch(/Fully on/);
    expect(Math.abs(r.pins.D9.current)).toBeLessThan(0.006);
    expect(r.warnings.some((w) => /diode across the motor/.test(w.text))).toBe(true);
    expect(r.warnings.some((w) => w.level === "danger")).toBe(false);
  });
  it("forbids powering a motor straight from a pin", () => {
    const m = part("motor", 12, R_A);
    const r = run([m], [wire("uno:D9", "e12"), wire("e14", "uno:GND-1")], { D9: { mode: "output", high: true } });
    expect(r.warnings.some((w) => /Never power a motor straight from a pin/.test(w.text))).toBe(true);
  });
});

describe("servo and ultrasonic sensor", () => {
  it("turns the servo when powered with a signal", () => {
    const s = part("servo", 5, R_A);
    const r = run([s], [wire("uno:GND-1", "e5"), wire("uno:5V", "e6"), wire("uno:D9", "e7")], { D9: { mode: "servo", angle: 90 } });
    expect(r.parts[s.id].angle).toBe(90);
  });
  it("measures when Trig is an output and Echo an input", () => {
    const u = part("hcsr04", 5, R_A, { distance: 20 });
    const r = run(
      [u],
      [wire("uno:5V", "e5"), wire("uno:D7", "e6"), wire("uno:D8", "e7"), wire("uno:GND-1", "e8")],
      { D7: { mode: "output", high: false } },
    );
    expect(r.parts[u.id].echo).toMatchObject({ cm: 20, micros: 1166 });
    expect(r.pins.D8.digital).toBe("LOW");
  });
});

import { WIRE_EXAMPLES } from "../../data/wireExamples";
import { blockedHoles, controllerFor } from "../bench";

describe("example circuits", () => {
  for (const ex of WIRE_EXAMPLES) {
    it(`${ex.name}: legs on the board, no danger`, () => {
      const blocked = blockedHoles(ex.board ?? "uno");
      for (const p of ex.parts) expect(legHoles(p).every((h) => h && !blocked.has(h)), `${p.id} legs`).toBe(true);
      for (const w of ex.wires) expect(blocked.has(w.a) || blocked.has(w.b), `${w.id} ends`).toBe(false);
      const r = simulate({ parts: ex.parts, wires: ex.wires, pins: ex.pins, powered: true, pressed: [], controller: controllerFor(ex.board ?? "uno") });
      expect(r.fault).toBeNull();
      expect(r.warnings.filter((w) => w.level !== "info").map((w) => w.text)).toEqual([]);
    });
  }
  const get = (id: string) => WIRE_EXAMPLES.find((e) => e.id === id)!;
  const sim = (id: string, pressed: string[] = []) => {
    const ex = get(id);
    return simulate({ parts: ex.parts, wires: ex.wires, pins: ex.pins, powered: true, pressed, controller: controllerFor(ex.board ?? "uno") });
  };
  it("blink lights the LED", () => expect(sim("blink").parts.led1.brightness).toBeGreaterThan(0.5));
  it("button reads LOW then HIGH", () => {
    expect(sim("button").pins.D2.digital).toBe("LOW");
    expect(sim("button", ["b1"]).pins.D2.digital).toBe("HIGH");
  });
  it("dimmer: A0 reads about half, LED at half duty", () => {
    const r = sim("dimmer");
    expect(r.pins.A0.analog).toBeGreaterThan(500);
    expect(r.pins.A0.analog).toBeLessThan(524);
    expect(r.parts.led1.current).toBeGreaterThan(0.004);
  });
  it("motor spins, diode present, no info about the diode", () => {
    const r = sim("motor");
    expect(r.parts.m1.speed).toBeGreaterThan(0.9);
    expect(r.parts.d1.status).toBe("Blocking");
    expect(r.warnings.some((w) => /diode across/.test(w.text))).toBe(false);
  });
  it("servo turns", () => expect(sim("servo").parts.s1.angle).toBe(45));
  it("Pico LED: GP15 lights the LED, inside the pin's 4 mA", () => {
    const r = sim("pico-led");
    expect(r.parts.led1.current).toBeGreaterThan(0.002);
    expect(r.parts.led1.current).toBeLessThan(0.004);
    expect(r.pins.GP15.connected).toBe(true);
  });
  it("Pico button: the pull-up reads HIGH, pressed reads LOW", () => {
    expect(sim("pico-button").pins.GP14.digital).toBe("HIGH");
    expect(sim("pico-button", ["b1"]).pins.GP14.digital).toBe("LOW");
  });
  it("distance sensor measures", () => expect(sim("distance").parts.u1.echo?.cm).toBe(25));
});
