import type { Pin, PinGroup } from "../types";

/**
 * Small helpers so every board's pin list reads the same way and the
 * plain-English tooltips stay consistent across boards.
 */

export function pin(
  id: string,
  x: number,
  y: number,
  groups: PinGroup[],
  tip: string,
  o: { name?: string; silk?: string; roles?: string[]; pad?: { w: number; d: number } } = {},
): Pin {
  return { id, name: o.name ?? id, silk: o.silk ?? o.name ?? id, x, y, groups, roles: o.roles, tip, pad: o.pad };
}

export const tipGnd = (n = "GND") =>
  `${n}: ground, the 0 V side of the circuit. Every circuit you build needs a wire back to a GND pin.`;

export const tip3v3 = (n = "3.3V", extra = "") =>
  `${n}: a steady 3.3 volt supply from the board's regulator, for sensors and small parts that need 3.3 V.${extra ? " " + extra : ""}`;

export const tip5v = (n = "5V", extra = "") =>
  `${n}: the board's 5 volt supply. Use it to power small 5 V parts like some sensors and LED strips.${extra ? " " + extra : ""}`;

/** Digital pin: ON is the logic voltage, OFF is 0 V. */
export const tipGpio = (n: string, v: string, extra = "") =>
  `${n}: a digital GPIO pin. It can be ON (${v}) or OFF (0 V).${extra ? " " + extra : ""}`;

export const tipAnalog = (n: string, range: string, max: string, extra = "") =>
  `${n}: an analog input. It measures a voltage between ${range} and turns it into a number from 0 to ${max}.${extra ? " " + extra : ""}`;

export const PWM_NOTE = "It can also do PWM (marked ~): switching very fast to dim an LED or set a motor's speed.";

export const EXPLAIN_MCU =
  "A microcontroller: one small chip that runs a single program the moment it gets power. No operating system, no screen.";
