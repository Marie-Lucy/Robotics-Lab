/**
 * Arduino Uno R3 layout in board-local mm (lower-left origin, USB on the left).
 *
 * Sourced (exact): outline, mounting holes, header pins, USB-B and barrel-jack
 * envelopes. These come from the KiCad footprint Arduino_UNO_R3_WithMountingHoles,
 * shifted by (+27.94, +2.54) mm.
 *
 * Approximate: every other part position, estimated from the board's
 * well-known layout. These are listed in VERIFY.md.
 */
import type { Hole } from "../shared/pcb";
import type { Passive } from "../components/SmdParts";

export const UNO_OUTLINE: [number, number][] = [
  [0, 0],
  [66.04, 0],
  [68.58, 2.54],
  [68.58, 37.85],
  [66.04, 40.39],
  [66.04, 51.82],
  [64.52, 53.34],
  [0, 53.34],
];

export const UNO_HOLES: Hole[] = [
  { x: 13.97, y: 2.54, d: 3.2 },
  { x: 15.24, y: 50.8, d: 3.2 },
  { x: 66.04, y: 7.62, d: 3.2 },
  { x: 66.04, y: 35.56, d: 3.2 },
];

/** Header blocks: first and last pin x, row y. */
export const UNO_HEADERS = {
  power: { x0: 27.94, x1: 45.72, y: 2.54, n: 8 },
  analog: { x0: 50.8, x1: 63.5, y: 2.54, n: 6 },
  digitalHigh: { x0: 18.8, x1: 41.66, y: 50.8, n: 10 },
  digitalLow: { x0: 45.72, x1: 63.5, y: 50.8, n: 8 },
} as const;

/** Exact envelopes from the KiCad courtyard. */
export const UNO_USB = { x: 1.59, y: 38.1, len: 15.88, width: 12.0, height: 10.9 };
export const UNO_JACK = { x: 4.77, y: 7.62, len: 13.33, width: 8.89, height: 11.0 };

/** Approximate positions (VERIFY.md). */
export const UNO_PARTS = {
  mcu: { x: 46.6, y: 16.5 },
  usbChip: { x: 19.5, y: 37.6 },
  crystal: { x: 17.5, y: 27.5 },
  resonator: { x: 33.6, y: 25.2 },
  reg5: { x: 17.5, y: 8.2 },
  reg33: { x: 25.0, y: 9.5 },
  capA: { x: 15.2, y: 17.2 },
  capB: { x: 22.2, y: 17.2 },
  opamp: { x: 27.6, y: 25.4 },
  polyfuse: { x: 12.0, y: 33.6 },
  reset: { x: 6.0, y: 49.0 },
  icsp: { x: 63.5, y: 26.67 },
  icspUsb: { x: 19.0, y: 45.5 },
  ledL: { x: 27.6, y: 41.4 },
  ledTx: { x: 27.6, y: 38.4 },
  ledRx: { x: 27.6, y: 35.6 },
  ledOn: { x: 59.6, y: 38.0 },
} as const;

/** Small decorative 0603/0805 passives around the parts above (illustrative). */
export const UNO_PASSIVES: Passive[] = [
  // around the USB chip
  { x: 14.6, y: 36.4, kind: "c", rot: true },
  { x: 14.6, y: 39.4, kind: "c", rot: true },
  { x: 23.6, y: 35.2, kind: "r" },
  { x: 23.6, y: 37.0, kind: "r" },
  { x: 23.6, y: 38.8, kind: "c" },
  { x: 19.5, y: 41.6, kind: "c" },
  { x: 17.0, y: 33.0, kind: "r", rot: true },
  { x: 21.6, y: 33.0, kind: "c", rot: true },
  // LED resistors
  { x: 30.2, y: 41.4, kind: "r" },
  { x: 30.2, y: 38.4, kind: "r" },
  { x: 30.2, y: 35.6, kind: "r" },
  { x: 62.2, y: 38.0, kind: "r" },
  // around the regulators and op-amp
  { x: 25.0, y: 13.0, kind: "c", size: "0805" },
  { x: 28.2, y: 13.0, kind: "c", size: "0805" },
  { x: 24.4, y: 28.6, kind: "r" },
  { x: 30.8, y: 28.6, kind: "r" },
  { x: 30.8, y: 22.6, kind: "c" },
  // around the main chip and resonator
  { x: 36.6, y: 25.2, kind: "c" },
  { x: 38.8, y: 25.2, kind: "c" },
  { x: 41.4, y: 24.6, kind: "r", rot: true },
  { x: 57.0, y: 25.2, kind: "c", size: "0805" },
  { x: 59.6, y: 25.2, kind: "r" },
  { x: 59.6, y: 28.4, kind: "c" },
  // reset network
  { x: 9.8, y: 47.2, kind: "r", rot: true },
  { x: 11.6, y: 47.2, kind: "c", rot: true },
];
