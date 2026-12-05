/**
 * What the simulator needs to know about the board that runs the code:
 * its pins, logic voltage, pin strength, supplies and the warnings to give.
 * One profile per board: the Arduino Uno (sim/uno.ts) and the Raspberry
 * Pi Pico (sim/pico.ts).
 */
import type { Elem } from "./mna";

export type Supply = {
  /** Element id of the voltage source. */
  id: string;
  /** Above this current (A) the supply cuts out: treated as a short circuit. */
  shortAt: number;
  /** Above this current (A) it is overloaded but keeps going. */
  warnAt?: number;
  warnText?: string;
};

export interface Controller {
  id: "uno" | "pico";
  /** Short name used in messages: "Uno", "Pico". */
  name: string;
  /** Logic HIGH voltage of the GPIO pins. */
  vcc: number;
  /** Pins the code can control, in board order. */
  gpio: readonly string[];
  /** Net key of the board's ground. */
  gnd: string;
  /** Net keys that are joined on the board itself (all the GND pins, for example). */
  joins: [string, string][];
  /** Net key of a GPIO pin. */
  pinNet(pin: string): string;
  /** Net key of a hole that belongs to this board (its own header), or null. */
  holeNet(hole: string): string | null;
  /** Supplies and fixed resistors on the board, when it is powered. */
  power(node: (key: string) => number, fresh: () => number): Elem[];
  /** True when something on the bench switches the board off (a pin held to GND). */
  heldOff?(same: (a: string, b: string) => boolean): string | null;
  /** The main supply, for the short-circuit check, then any others. */
  supplies: Supply[];
  shortText(amps: string): string;

  pinROut: number;
  pullUpR: number;
  pullDownR: number;
  vIL: number;
  vIH: number;
  /** Highest safe voltage on a GPIO pin. */
  pinVMax: number;
  /** Per-pin current that is fine all day, and the most it can give, A. */
  pinISafe: number;
  pinIMax: number;
  /** Sum of all pin currents allowed, A. */
  totalIMax?: number;
  /** analogRead / read_u16 value for a voltage, when the pin can read analog. */
  analog(pin: string, v: number): number | undefined;

  pinOverText(pin: string, mA: string, motor: boolean): string;
  pinWarnText(pin: string, mA: string): string;
  totalText?(mA: string): string;
  overVoltText(pin: string, volts: string): string;
  floatText(pin: string): string;
  /** Voltage a 5 V part (servo, HC-SR04) can be powered from on this board. */
  fiveVoltName: string;
}
