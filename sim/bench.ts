/**
 * Which board sits on the Wire bench, and what it takes up.
 *
 * The Uno sits beside the breadboard and is reached by "uno:<pin>" wire ends.
 * The Pico is pushed into the breadboard itself, across the centre channel,
 * with pin 1 in column PICO_COL: its pins fill rows h (pins 1–20) and c
 * (pins 40–21), and its body covers rows d–g between them. Rows a, b, i and
 * j of those columns stay free and reach the pin above them through the strip.
 */
import { bbHole } from "./breadboard";
import type { Controller } from "./controller";
import { PICO_PINOUT, picoController, picoHole } from "./pico";
import { UNO } from "./uno";

export type BenchBoard = "uno" | "pico";

/** Breadboard column of the Pico's pin 1 (columns 1–20 hold it, 21–30 stay free). */
export const PICO_COL = 1;
export const PICO = picoController(PICO_COL);

export const controllerFor = (b: BenchBoard): Controller => (b === "pico" ? PICO : UNO);

const PICO_ROWS = ["c", "d", "e", "f", "g", "h"] as const;
const PICO_BLOCKED = new Set<string>();
for (let c = PICO_COL; c < PICO_COL + 20; c++) for (const r of PICO_ROWS) PICO_BLOCKED.add(`${r}${c}`);
const NONE = new Set<string>();

/** Holes the board itself fills, so nothing else can go in them. */
export const blockedHoles = (b: BenchBoard): ReadonlySet<string> => (b === "pico" ? PICO_BLOCKED : NONE);

export type PicoPin = { pad: number; id: string; hole: string };

/** Pico pins by the breadboard strip they are pushed into. */
const PICO_BY_STRIP = new Map<string, PicoPin>();
for (let pad = 1; pad <= 40; pad++) {
  const hole = picoHole(pad, PICO_COL);
  PICO_BY_STRIP.set(bbHole(hole)!.strip, { pad, id: PICO_PINOUT[pad], hole });
}

/** The Pico pin joined to a breadboard hole through its strip (rows a–e or f–j of a Pico column). */
export function picoPinAt(hole: string): PicoPin | null {
  const h = bbHole(hole);
  return h ? (PICO_BY_STRIP.get(h.strip) ?? null) : null;
}

/** Is this net one of the board's own pins? (A fixed terminal for the project checks.) */
export function isBoardNet(b: BenchBoard, net: string): boolean {
  if (net.startsWith(`${b}:`)) return true;
  return b === "pico" && net.startsWith("bb:") && PICO_BY_STRIP.has(net.slice(3));
}

/** A free hole in the same strip as a Pico pin: the one to wire to. Rows a/b for the top pins, i/j for the bottom. */
export function picoFreeHoles(pad: number): string[] {
  const c = pad <= 20 ? PICO_COL + pad - 1 : PICO_COL + 40 - pad;
  return pad <= 20 ? [`i${c}`, `j${c}`] : [`a${c}`, `b${c}`];
}
