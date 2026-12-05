import { describe, expect, it } from "vitest";
import { simulate, type Wire } from "../simulate";
import type { PartProps, PartType, PlacedPart } from "../parts";
import type { PinCtl } from "../uno";
import { PICO_PINOUT, picoAdc, picoController, picoHole } from "../pico";
import { PICO } from "../../data/specs/pico";

let n = 0;
const part = (type: PartType, c: number, r: number, props: PartProps = {}, rot: 0 | 1 | 2 | 3 = 0): PlacedPart => ({ id: `${type}${n++}`, type, c, r, rot, props });
const wire = (a: string, b: string): Wire => ({ id: `w${n++}`, a, b, color: "red" });
const COL = 6;
const pico = picoController(COL);
/** Breadboard hole of a Pico pin id, in its own row (c or h). */
const at = (id: string) => picoHole(+Object.entries(PICO_PINOUT).find(([, v]) => v === id)![0], COL);
/** The same strip, two rows further out (row a for the top side, row j for the bottom). */
const outer = (id: string) => at(id).replace(/^c/, "a").replace(/^h/, "j");
const run = (parts: PlacedPart[], wires: Wire[], pins: Record<string, PinCtl> = {}, pressed: string[] = []) =>
  simulate({ parts, wires, pins, powered: true, pressed, controller: pico });
const R_A = 5;
const R_C = 3;
const GND = wire(outer("GND-23"), "T-1");

describe("Pico pinout", () => {
  it("matches the board data", () => {
    // data/specs/pico.ts: pins 1–20 on the bottom row from the USB end, 21–40 back along the top
    for (const p of PICO.pins) {
      if (p.y > 2 && p.y < 19) continue; // the debug pads at the far end
      const pad = p.y < 10 ? Math.round((p.x - 1.37) / 2.54) + 1 : 21 + Math.round((49.63 - p.x) / 2.54);
      expect(PICO_PINOUT[pad], `pad ${pad}`).toBe(p.id);
    }
    expect(Object.keys(PICO_PINOUT)).toHaveLength(40);
  });
  it("sits across the channel, pin 1 in row h, pin 40 above it in row c", () => {
    expect(picoHole(1, COL)).toBe("h6");
    expect(picoHole(20, COL)).toBe("h25");
    expect(picoHole(21, COL)).toBe("c25");
    expect(picoHole(40, COL)).toBe("c6");
  });
});

describe("Pico circuits", () => {
  /** GP16 → LED (a26 → a27) → 220 Ω → GND rail. */
  const ledCircuit = (ohms = 220) => {
    const led = part("led", 26, R_A, { color: "red" });
    const res = part("resistor", 27, R_C, { ohms }, 1);
    return { led, parts: [led, res], wires: [wire("b25", "b26"), GND] };
  };

  it("lights an LED at 3.3 V through 220 Ω", () => {
    const { led, parts, wires } = ledCircuit();
    const r = run(parts, wires, { GP16: { mode: "output", high: true } });
    // (3.3 − 1.8 V) / (170 Ω pin + 220 Ω + 10 Ω LED) ≈ 3.75 mA
    expect(r.parts[led.id].current).toBeCloseTo(1.5 / 400, 4);
    expect(r.pins.GP16.connected).toBe(true);
    expect(r.warnings.filter((w) => w.level !== "info")).toHaveLength(0);
  });

  it("warns above the 4 mA a pin is set up for", () => {
    const { parts, wires } = ledCircuit(47);
    const r = run(parts, wires, { GP16: { mode: "output", high: true } });
    expect(r.warnings.some((w) => w.pinId === "GP16" && w.level === "warn" && /4 mA/.test(w.text))).toBe(true);
  });

  it("reads a button with the internal pull-up and pull-down", () => {
    // button legs a28/d28 (left) and a30/d30 (right): pressing joins GP16's wire to GND
    const btn = part("button", 28, R_A);
    const wires = [wire("b25", "e28"), GND];
    const parts = [btn];
    // the button's right legs go to GND
    wires.push(wire("e30", "T-2"));
    const up = run(parts, wires, { GP16: { mode: "pullup" } });
    expect(up.pins.GP16.digital).toBe("HIGH");
    const pressed = run(parts, wires, { GP16: { mode: "pullup" } }, [btn.id]);
    expect(pressed.pins.GP16.digital).toBe("LOW");
    const down = run(parts, [wire("b25", "b28")], { GP16: { mode: "pulldown" } });
    expect(down.pins.GP16.digital).toBe("LOW");
  });

  it("says a wired input with no pull is floating, in MicroPython words", () => {
    const r = run([], [wire("b25", "b28")], {});
    expect(r.pins.GP16.digital).toBe("floating");
    expect(r.warnings.some((w) => w.pinId === "GP16" && /Pin\.PULL_UP/.test(w.text))).toBe(true);
  });

  it("warns that 5 V on a pin damages the Pico", () => {
    const r = run([], [wire(outer("VBUS"), outer("GP16"))], {});
    expect(r.warnings.some((w) => w.pinId === "GP16" && w.level === "danger" && /3\.8 V/.test(w.text))).toBe(true);
  });

  it("reads a potentiometer on GP26 as read_u16", () => {
    // pot legs a26 / a28 (wiper) / a30: 3V3 – wiper – GND
    const pot = part("pot", 26, R_A, { pos: 0.5 });
    const wires = [wire(outer("3V3"), "b26"), wire(outer("GP26"), "b28"), wire("b30", "T-3"), GND];
    const r = run([pot], wires, {});
    expect(r.pins.GP26.analog).toBeGreaterThan(30000);
    expect(r.pins.GP26.analog).toBeLessThan(35500);
    expect(r.pins.GP16.analog).toBeUndefined();
  });

  it("scales the 12-bit ADC to 16 bits the way MicroPython does", () => {
    expect(picoAdc(0).u16).toBe(0);
    expect(picoAdc(3.3).raw).toBe(4095);
    expect(picoAdc(3.3).u16).toBe(65535);
    expect(picoAdc(1.65).raw).toBe(2048);
    expect(picoAdc(1.65).u16).toBe((2048 << 4) | (2048 >> 8));
  });

  it("switches off when 3V3_EN or RUN is joined to GND", () => {
    const { parts, wires } = ledCircuit();
    const en = run(parts, [...wires, wire(outer("3V3_EN"), outer("GND-38"))], { GP16: { mode: "output", high: true } });
    expect(en.off).toMatch(/3V3_EN/);
    expect(en.pins.GP16.voltage).toBe(0);
    const reset = run(parts, [...wires, wire(outer("RUN"), "T-4")], { GP16: { mode: "output", high: true } });
    expect(reset.off).toMatch(/reset/);
  });

  it("finds a short from 3V3 to GND", () => {
    const r = run([], [wire(outer("3V3"), outer("GND-38"))], {});
    expect(r.fault).toBe("short");
    expect(r.warnings[0].text).toMatch(/USB port/);
  });

  it("gives VSYS about a Schottky drop below VBUS", () => {
    const r = run([part("resistor", 1, R_A, { ohms: 1000 })], [wire(outer("VSYS"), "b5"), wire("b1", "T-5"), GND], {});
    const v = Math.abs(r.parts[Object.keys(r.parts)[0]].voltage);
    expect(v).toBeGreaterThan(4.6);
    expect(v).toBeLessThan(4.75);
  });
});
