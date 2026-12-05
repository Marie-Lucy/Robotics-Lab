/**
 * The parts you can put on the breadboard, with their legs on the 0.1" grid
 * and the numbers the simulator uses. Values that come from typical
 * datasheets are listed in VERIFY.md.
 */
import { bbHoleAt } from "./breadboard";

export type LedColor = "red" | "yellow" | "green" | "blue" | "white";

/**
 * LED model: a piecewise-linear diode, V = vf0 + I × rs, giving the
 * datasheet-typical forward voltage at 20 mA (red ≈ 2.0 V, blue ≈ 3.1 V).
 */
export const LED_MODEL: Record<LedColor, { vf0: number; rs: number; hex: string; label: string }> = {
  red: { vf0: 1.8, rs: 10, hex: "#ff2a1a", label: "Red" },
  yellow: { vf0: 1.9, rs: 10, hex: "#ffc21a", label: "Yellow" },
  green: { vf0: 1.9, rs: 12, hex: "#36e05a", label: "Green" },
  blue: { vf0: 2.8, rs: 15, hex: "#2f6bff", label: "Blue" },
  white: { vf0: 2.8, rs: 15, hex: "#f4f1ff", label: "White" },
};
/** Typical 5 mm indicator LED: 20 mA continuous, 30 mA absolute maximum. */
export const LED_I_NOMINAL = 0.02;
export const LED_I_MAX = 0.03;

export const RESISTOR_VALUES = [220, 330, 1000, 10000] as const;
export type ResistorValue = (typeof RESISTOR_VALUES)[number];

/** 4-band colour code: two digits, multiplier, gold (5 %) tolerance. */
const BAND = ["black", "brown", "red", "orange", "yellow", "green", "blue", "violet", "grey", "white"] as const;
export const BAND_HEX: Record<string, string> = {
  black: "#141414",
  brown: "#6b3a1e",
  red: "#d0231b",
  orange: "#f07c12",
  yellow: "#f3cf1a",
  green: "#1f9a3a",
  blue: "#1f4fd0",
  violet: "#7a37c8",
  grey: "#8a8a8a",
  white: "#f2f2f2",
  gold: "#c9a227",
};
export function resistorBands(ohms: number): string[] {
  const exp = Math.floor(Math.log10(ohms)) - 1;
  const digits = Math.round(ohms / 10 ** exp);
  return [BAND[Math.floor(digits / 10)], BAND[digits % 10], BAND[exp], "gold"];
}
export function formatOhms(ohms: number) {
  return ohms >= 1000 ? `${ohms / 1000} kΩ` : `${ohms} Ω`;
}

export type PartType =
  | "led"
  | "resistor"
  | "button"
  | "pot"
  | "ldr"
  | "hcsr04"
  | "motor"
  | "transistor"
  | "diode"
  | "servo";

export type PartProps = {
  color?: LedColor;
  ohms?: number;
  /** Potentiometer knob 0…1 (fraction of the way from leg 1 to leg 3). */
  pos?: number;
  /** Light level on the photoresistor 0 (dark) … 1 (bright room). */
  light?: number;
  /** Distance to the object in front of the ultrasonic sensor, cm. */
  distance?: number;
};

export type Leg = { name: string; dc: number; dr: number };

export type PartDef = {
  type: PartType;
  name: string;
  /** Short name for the parts bin. */
  short: string;
  /** "What this does" for beginners. */
  tip: string;
  legs: Leg[];
  defaults: PartProps;
};

export const PART_DEFS: Record<PartType, PartDef> = {
  led: {
    type: "led",
    name: "LED",
    short: "LED",
    tip: "A light that only lets current flow one way: in at the long leg (+, anode), out at the short leg (−, cathode). It always needs a resistor in series.",
    legs: [
      { name: "Anode (+, long leg)", dc: 0, dr: 0 },
      { name: "Cathode (−, short leg)", dc: 1, dr: 0 },
    ],
    defaults: { color: "red" },
  },
  resistor: {
    type: "resistor",
    name: "Resistor",
    short: "Resistor",
    tip: "Limits how much current can flow. The coloured bands tell you its value in ohms (Ω).",
    legs: [
      { name: "Leg 1", dc: 0, dr: 0 },
      { name: "Leg 2", dc: 4, dr: 0 },
    ],
    defaults: { ohms: 220 },
  },
  button: {
    type: "button",
    name: "Pushbutton",
    short: "Button",
    tip: "A switch that connects while you hold it down. Put it across the middle gap. The two legs on the left are always joined, so are the two on the right; pressing joins left to right.",
    legs: [
      { name: "Left top", dc: 0, dr: 0 },
      { name: "Right top", dc: 2, dr: 0 },
      { name: "Left bottom", dc: 0, dr: -3 },
      { name: "Right bottom", dc: 2, dr: -3 },
    ],
    defaults: {},
  },
  pot: {
    type: "pot",
    name: "Potentiometer (10 kΩ)",
    short: "Potentiometer",
    tip: "A knob that changes resistance. With the outer legs on 5V and GND, the middle leg (the wiper) gives any voltage in between.",
    legs: [
      { name: "Leg 1", dc: 0, dr: 0 },
      { name: "Wiper (middle)", dc: 2, dr: 0 },
      { name: "Leg 3", dc: 4, dr: 0 },
    ],
    defaults: { pos: 0.5 },
  },
  ldr: {
    type: "ldr",
    name: "Photoresistor",
    short: "Photoresistor",
    tip: "A resistor that changes with light: low resistance in bright light, very high in the dark. Pair it with a fixed resistor to read light levels.",
    legs: [
      { name: "Leg 1", dc: 0, dr: 0 },
      { name: "Leg 2", dc: 2, dr: 0 },
    ],
    defaults: { light: 0.6 },
  },
  hcsr04: {
    type: "hcsr04",
    name: "HC-SR04 ultrasonic sensor",
    short: "Ultrasonic sensor",
    tip: "Measures distance with sound you can't hear. A short pulse on Trig sends a ping; Echo goes HIGH for as long as the echo took to come back.",
    legs: [
      { name: "VCC (5V)", dc: 0, dr: 0 },
      { name: "Trig", dc: 1, dr: 0 },
      { name: "Echo", dc: 2, dr: 0 },
      { name: "GND", dc: 3, dr: 0 },
    ],
    defaults: { distance: 30 },
  },
  motor: {
    type: "motor",
    name: "DC motor",
    short: "DC motor",
    tip: "Spins when current flows through it. It needs far more current than a pin can give, so drive it with a transistor.",
    legs: [
      { name: "Red lead", dc: 0, dr: 0 },
      { name: "Black lead", dc: 2, dr: 0 },
    ],
    defaults: {},
  },
  transistor: {
    type: "transistor",
    name: "NPN transistor (PN2222A)",
    short: "Transistor",
    tip: "An electronic switch. A small current into the base (middle leg) lets a much bigger current flow from collector to emitter.",
    legs: [
      { name: "Emitter", dc: 0, dr: 0 },
      { name: "Base", dc: 1, dr: 0 },
      { name: "Collector", dc: 2, dr: 0 },
    ],
    defaults: {},
  },
  diode: {
    type: "diode",
    name: "Diode (1N4001)",
    short: "Diode",
    tip: "A one-way valve for current. Across a motor it soaks up the voltage spike the motor makes when it switches off. The stripe marks the cathode.",
    legs: [
      { name: "Anode", dc: 0, dr: 0 },
      { name: "Cathode (stripe)", dc: 4, dr: 0 },
    ],
    defaults: {},
  },
  servo: {
    type: "servo",
    name: "SG90 micro servo",
    short: "Servo",
    tip: "A motor that turns to an angle you choose, from 0° to 180°. Brown wire to GND, red to 5V, orange to a signal pin.",
    legs: [
      { name: "GND (brown)", dc: 0, dr: 0 },
      { name: "5V (red)", dc: 1, dr: 0 },
      { name: "Signal (orange)", dc: 2, dr: 0 },
    ],
    defaults: {},
  },
};

export const PART_ORDER: PartType[] = ["led", "resistor", "button", "pot", "ldr", "hcsr04", "motor", "transistor", "diode", "servo"];

export type PlacedPart = {
  id: string;
  type: PartType;
  /** Grid position of leg 0. */
  c: number;
  r: number;
  /** Quarter turns, counter-clockwise when seen from above. */
  rot: 0 | 1 | 2 | 3;
  props: PartProps;
};

/** Leg offsets after rotation. */
export function rotateLeg(dc: number, dr: number, rot: number): [number, number] {
  let x = dc;
  let y = dr;
  for (let i = 0; i < ((rot % 4) + 4) % 4; i++) [x, y] = [-y, x];
  return [x + 0, y + 0];
}

/** Hole ids under each leg, or null where a leg misses the breadboard. */
export function legHoles(p: Pick<PlacedPart, "type" | "c" | "r" | "rot">): (string | null)[] {
  return PART_DEFS[p.type].legs.map((l) => {
    const [dc, dr] = rotateLeg(l.dc, l.dr, p.rot);
    return bbHoleAt(p.c + dc, p.r + dr)?.id ?? null;
  });
}

/** Photoresistor (GL5528-class): about 10 kΩ in a bright room, about 1 MΩ in the dark. */
export function ldrOhms(light: number) {
  const l = Math.min(1, Math.max(0, light));
  return Math.round(10 ** (6 - 2 * l));
}

/** Ultrasonic sensor: echo pulse length for a distance (sound ≈ 343 m/s, there and back). */
export function echoMicros(cm: number) {
  return Math.round((cm * 2) / 0.0343);
}
