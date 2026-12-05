/**
 * The Raspberry Pi Pico (RP2040) as the simulator sees it: pushed into the
 * breadboard across the centre channel, USB end on the left, powered from USB.
 *
 * Pin numbers and names: Raspberry Pi Pico datasheet, pinout (Figure 2/4).
 * Pins 1–20 sit in row h from the USB end, pins 21–40 come back along row c
 * (the rows are 7 holes apart: 17.78 mm, the Pico's row spacing).
 *
 * Electrical numbers (RP2040 datasheet, table 646, IOVDD = 3.3 V):
 *   VIH ≥ 2.0 V, VIL ≤ 0.8 V, pull-up and pull-down 50–80 kΩ,
 *   VOH ≥ 2.62 V at the pin's drive current (4 mA after reset, PADS_BANK0 DRIVE = 1),
 *   at most 50 mA in total sourced by all GPIO (IIOVDD_MAX), voltage on a pin ≤ IOVDD + 0.5 V.
 * Pico datasheet: keep the 3V3 pin load under 300 mA; ADC_VREF is the 3.3 V
 * through 201 Ω; 3V3_EN is pulled up to VSYS by 100 kΩ (to GND = board off);
 * RUN has a ~50 kΩ pull-up (to GND = held in reset); VSYS = VBUS through a Schottky diode.
 * See VERIFY.md for the values that are modelling choices.
 */
import type { Controller } from "./controller";
import { bbHole } from "./breadboard";

export const PICO_VCC = 3.3;
/** Output resistance from the datasheet's worst case: (3.3 − 2.62 V) / 4 mA ≈ 170 Ω. */
export const PICO_R_OUT = 170;
/** Middle of the 50–80 kΩ range. */
export const PICO_PULL_R = 65_000;
export const PICO_V_IL = 0.8;
export const PICO_V_IH = 2.0;
export const PICO_PIN_I_SAFE = 0.004;
export const PICO_TOTAL_I_MAX = 0.05;
export const PICO_3V3_I_MAX = 0.3;
/** Schottky drop between VBUS and VSYS (modelling value, see VERIFY.md). */
export const PICO_SCHOTTKY_VF = 0.3;

const GND_PADS = [3, 8, 13, 18, 23, 28, 38];
const OTHER: Record<number, string> = { 30: "RUN", 33: "AGND", 35: "ADC_VREF", 36: "3V3", 37: "3V3_EN", 39: "VSYS", 40: "VBUS" };

/** Physical pin number (1–40) → pin id, matching data/specs/pico.ts. */
export const PICO_PINOUT: Record<number, string> = {};
{
  let g = 0;
  for (let p = 1; p <= 29; p++) {
    if (GND_PADS.includes(p)) PICO_PINOUT[p] = `GND-${p}`;
    else if (p !== 30) PICO_PINOUT[p] = `GP${g++}`;
  }
  // GP23–25 are used on the board (SMPS, VBUS sense, LED); the header jumps to GP26
  PICO_PINOUT[31] = "GP26";
  PICO_PINOUT[32] = "GP27";
  PICO_PINOUT[34] = "GP28";
  PICO_PINOUT[38] = "GND-38";
  for (const [p, id] of Object.entries(OTHER)) PICO_PINOUT[+p] = id;
}

/** GPIO pins on the header, plus GP25 (the on-board LED). */
export const PICO_GPIO = [...Array.from({ length: 23 }, (_, i) => `GP${i}`), "GP25", "GP26", "GP27", "GP28"];
export const PICO_ADC_PINS = ["GP26", "GP27", "GP28"];

/** Breadboard hole of a physical pin when pin 1 is in column `col`. */
export function picoHole(pad: number, col: number): string {
  return pad <= 20 ? `h${col + pad - 1}` : `c${col + 40 - pad}`;
}

/** The 12-bit ADC reading for a voltage, and MicroPython's read_u16 of it (raw << 4 | raw >> 8, ports/rp2/machine_adc.c). */
export function picoAdc(v: number) {
  const raw = Math.min(4095, Math.max(0, Math.floor((v * 4096) / PICO_VCC)));
  return { raw, u16: (raw << 4) | (raw >> 8) };
}

/** A Pico with pin 1 in breadboard column `col` (1–11, so all 20 columns fit). */
export function picoController(col = 6): Controller {
  const hole: Record<string, string> = {};
  for (let p = 1; p <= 40; p++) hole[PICO_PINOUT[p]] = picoHole(p, col);
  const net = (id: string) => `bb:${bbHole(hole[id])!.strip}`;
  const gnds = GND_PADS.map((p) => net(PICO_PINOUT[p]));
  return {
    id: "pico",
    name: "Pico",
    vcc: PICO_VCC,
    gpio: PICO_GPIO,
    gnd: "pico:GND",
    joins: [...gnds, net("AGND")].map((g) => ["pico:GND", g] as [string, string]),
    // the on-board LED (GP25) is not on the header: it gets a net of its own, and the
    // board model shows it lit from the pin setting rather than a solved current
    pinNet: (pin) => (pin === "GP25" ? "pico:GP25" : net(pin)),
    holeNet: () => null,
    power(node, fresh) {
      const vbus = node(net("VBUS"));
      const vsys = node(net("VSYS"));
      const v33 = node(net("3V3"));
      const iBus = fresh();
      const i33 = fresh();
      return [
        { kind: "V", id: "src:VBUS", p: iBus, n: 0, v: 5 },
        { kind: "R", id: "src:VBUS:r", a: iBus, b: vbus, r: 0.05 },
        { kind: "D", id: "pico:D1", a: vbus, k: vsys, vf: PICO_SCHOTTKY_VF, rs: 0.1 },
        { kind: "V", id: "src:3V3", p: i33, n: 0, v: PICO_VCC },
        { kind: "R", id: "src:3V3:r", a: i33, b: v33, r: 0.1 },
        { kind: "R", id: "pico:VREF", a: v33, b: node(net("ADC_VREF")), r: 201 },
        { kind: "R", id: "pico:EN:pullup", a: vsys, b: node(net("3V3_EN")), r: 100_000 },
        { kind: "R", id: "pico:RUN:pullup", a: v33, b: node(net("RUN")), r: 50_000 },
      ];
    },
    heldOff(same) {
      if (same(net("3V3_EN"), "pico:GND")) return "3V3_EN is joined to GND, which switches off the Pico's 3.3 V supply. The Pico is off.";
      if (same(net("RUN"), "pico:GND")) return "RUN is joined to GND, which holds the Pico in reset. Nothing runs until it is let go.";
      return null;
    },
    supplies: [
      { id: "src:VBUS", shortAt: 0.5 },
      {
        id: "src:3V3",
        shortAt: 1,
        warnAt: PICO_3V3_I_MAX,
        warnText: "The 3V3 pin should give at most about 300 mA. Power bigger loads from VBUS (5 V) instead.",
      },
    ],
    shortText: (a) =>
      `Short circuit! The board would pull ${a}. A supply pin (VBUS, VSYS or 3V3) is joined straight to GND somewhere. A real computer's USB port would cut the power. Remove the wire that makes the short.`,
    pinROut: PICO_R_OUT,
    pullUpR: PICO_PULL_R,
    pullDownR: PICO_PULL_R,
    vIL: PICO_V_IL,
    vIH: PICO_V_IH,
    pinVMax: PICO_VCC + 0.5,
    pinISafe: PICO_PIN_I_SAFE,
    pinIMax: 0.012,
    totalIMax: PICO_TOTAL_I_MAX,
    analog: (pin, v) => (PICO_ADC_PINS.includes(pin) ? picoAdc(v).u16 : undefined),
    pinOverText: (pin, mA, motor) =>
      motor
        ? `Never power a motor straight from a pin. ${pin} would have to give ${mA}, far more than a Pico pin can. Let the pin switch a transistor, and power the motor from VBUS.`
        : `${pin} would have to supply ${mA}. A Pico pin is set up for 4 mA (12 mA at its strongest setting), so the voltage collapses and the chip is stressed. Use a bigger resistor.`,
    pinWarnText: (pin, mA) =>
      `${pin} is supplying ${mA}, more than the 4 mA a Pico pin is set up for, so its voltage sags below 3.3 V. That is fine for an LED, but use a bigger resistor to stay in spec.`,
    totalText: (mA) => `All the Pico's pins together are supplying ${mA}. The RP2040 allows 50 mA in total, so this would damage the chip.`,
    overVoltText: (pin, volts) =>
      `${pin} sees ${volts}. Pico pins work at 3.3 V and must never get more than about 3.8 V, so this would damage the chip. Use a voltage divider (for example 1 kΩ and 2 kΩ) to bring 5 V signals down.`,
    floatText: (pin) =>
      `${pin} is floating: nothing pulls it HIGH or LOW, so it would read random values. Use Pin.PULL_UP or Pin.PULL_DOWN, or add a 10 kΩ resistor to GND.`,
    fiveVoltName: "VBUS",
  };
}
