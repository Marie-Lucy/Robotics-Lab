import type { Controller } from "./controller";

/**
 * The Arduino Uno R3's header pins as the simulator sees them (USB powered).
 * Pin ids match data/boards.ts. Electrical numbers are typical ATmega328P
 * values at 5 V; see VERIFY.md.
 */
export const UNO_VCC = 5;
/** Output stage: about 25 Ω (≈ 4.5 V at 20 mA). */
export const PIN_R_OUT = 25;
/** Internal pull-up: 20–50 kΩ in the datasheet. */
export const PULLUP_R = 35_000;
/** Recommended and absolute-maximum current per I/O pin. */
export const PIN_I_SAFE = 0.02;
export const PIN_I_MAX = 0.04;
/** Digital input thresholds at 5 V: LOW below 0.3·VCC, HIGH above 0.6·VCC. */
export const V_IL = 1.5;
export const V_IH = 3.0;
/** USB current limit (resettable fuse on the Uno's USB input). */
export const USB_I_MAX = 0.5;
/** Most current to draw from the 3V3 pin (Arduino UNO R3 docs: "Maximum current draw is 50 mA"). */
export const REG33_I_MAX = 0.05;

export const DIGITAL_PINS = ["D0", "D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8", "D9", "D10", "D11", "D12", "D13"];
export const ANALOG_PINS = ["A0", "A1", "A2", "A3", "A4", "A5"];
export const GPIO_PINS = [...DIGITAL_PINS, ...ANALOG_PINS];
/** analogWrite works on these (marked ~ on the board). */
export const PWM_PINS = new Set(["D3", "D5", "D6", "D9", "D10", "D11"]);

/** Which electrical net each header pin belongs to. */
export function unoNet(pinId: string): string {
  if (pinId.startsWith("GND")) return "GND";
  if (pinId === "IOREF") return "5V";
  if (pinId === "SDA") return "A4";
  if (pinId === "SCL") return "A5";
  return pinId;
}

export type PinCtl =
  | { mode: "input" }
  | { mode: "pullup" }
  /** Internal pull-down resistor (the Pico has one; the Uno does not). */
  | { mode: "pulldown" }
  | { mode: "output"; high: boolean }
  | { mode: "pwm"; duty: number }
  /** Servo pulses. `duty` is the fraction of time HIGH, when the code sets it directly (MicroPython PWM); else 20 ms frames. */
  | { mode: "servo"; angle: number; duty?: number };

/** Arduino Servo library defaults: 544 µs at 0°, 2400 µs at 180°, every 20 ms. */
export function servoPulseMicros(angle: number) {
  return 544 + (Math.min(180, Math.max(0, angle)) / 180) * (2400 - 544);
}

const mAText = (pin: string, mA: string) => `${pin} would have to supply ${mA}.`;

export const UNO: Controller = {
  id: "uno",
  name: "Uno",
  vcc: UNO_VCC,
  gpio: GPIO_PINS,
  gnd: "uno:GND",
  joins: [],
  pinNet: (pin) => `uno:${unoNet(pin)}`,
  holeNet: (hole) => (hole.startsWith("uno:") ? `uno:${unoNet(hole.slice(4))}` : null),
  power(node, fresh) {
    const v5 = node("uno:5V");
    const i5 = fresh();
    const i33 = fresh();
    return [
      { kind: "V", id: "src:5V", p: i5, n: 0, v: UNO_VCC },
      { kind: "R", id: "src:5V:r", a: i5, b: v5, r: 0.05 },
      { kind: "V", id: "src:3V3", p: i33, n: 0, v: 3.3 },
      { kind: "R", id: "src:3V3:r", a: i33, b: node("uno:3V3"), r: 0.5 },
      { kind: "R", id: "uno:RESET:pullup", a: node("uno:RESET"), b: v5, r: 10_000 },
    ];
  },
  supplies: [
    { id: "src:5V", shortAt: USB_I_MAX },
    { id: "src:3V3", shortAt: Infinity, warnAt: REG33_I_MAX, warnText: "The 3.3V pin should give at most 50 mA. Power bigger loads from 5V instead." },
  ],
  shortText: (a) =>
    `Short circuit! The board would pull ${a} from USB. 5V is joined straight to GND somewhere. On a real Uno the USB fuse cuts the power. Remove the wire that makes the short.`,
  pinROut: PIN_R_OUT,
  pullUpR: PULLUP_R,
  pullDownR: Infinity,
  vIL: V_IL,
  vIH: V_IH,
  pinVMax: UNO_VCC + 0.5,
  pinISafe: PIN_I_SAFE,
  pinIMax: PIN_I_MAX,
  analog: (pin, v) => (ANALOG_PINS.includes(pin) ? Math.min(1023, Math.max(0, Math.floor((v * 1024) / UNO_VCC))) : undefined),
  pinOverText: (pin, mA, motor) =>
    motor
      ? `Never power a motor straight from a pin. ${pin} would have to give ${mA}, but a pin can give 40 mA at most, so the chip would be damaged. Let the pin switch a transistor, and power the motor from 5V.`
      : `${mAText(pin, mA)} A pin can give 40 mA at most (20 mA is the safe limit), so this would damage the chip.`,
  pinWarnText: (pin, mA) => `${pin} is supplying ${mA}, above the 20 mA that is safe to run all day. Use a bigger resistor.`,
  overVoltText: (pin, volts) => `${pin} sees ${volts}, more than the 5 V the Uno runs on. This would damage the chip.`,
  floatText: (pin) =>
    `${pin} is floating: nothing pulls it HIGH or LOW, so it would read random values. Add a 10 kΩ pull-down resistor to GND, or set the pin to INPUT_PULLUP.`,
  fiveVoltName: "5V",
};

/** The angle a servo turns to for a pulse length, the inverse of servoPulseMicros. */
export function servoAngle(micros: number) {
  return Math.min(180, Math.max(0, ((micros - 544) / (2400 - 544)) * 180));
}
