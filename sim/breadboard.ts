/**
 * Half-size solderless breadboard (400 tie points): 30 columns × rows a–j,
 * split by the centre channel, plus two power rails on each long side.
 *
 * Every hole sits on one 0.1" (2.54 mm) grid, addressed by integer (c, r):
 *   x = (c − 15.5) × 2.54 mm,  y = r × 2.54 + 1.27 mm   (board centre = origin, +y = back)
 *   rows a–e: r = 5 … 1, rows f–j: r = −2 … −6 (the channel is 3 pitches wide)
 *   top rails: r = 7 (−) and 8 (+); bottom rails: r = −8 (−) and −9 (+)
 * Rail holes come in 5 groups of 5 with a gap after each group, on columns 1–29.
 */
export const BB_PITCH = 2.54;
export const BB_COLS = 30;
export const BB_SIZE = { w: 82.5, d: 54.6, h: 8.5 };
export const ROW_LETTERS = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"] as const;

/** Row index r for each letter. */
const ROW_R: Record<string, number> = { a: 5, b: 4, c: 3, d: 2, e: 1, f: -2, g: -3, h: -4, i: -5, j: -6 };

export type RailId = "T+" | "T-" | "B+" | "B-";
export const RAILS: { id: RailId; r: number; sign: "+" | "-" }[] = [
  { id: "T+", r: 8, sign: "+" },
  { id: "T-", r: 7, sign: "-" },
  { id: "B-", r: -8, sign: "-" },
  { id: "B+", r: -9, sign: "+" },
];

/** Columns (1-based) that have a rail hole: 5 groups of 5, a gap column after each group. */
export const RAIL_COLS: number[] = [];
for (let g = 0; g < 5; g++) for (let k = 0; k < 5; k++) RAIL_COLS.push(1 + g * 6 + k);

export function holeXY(c: number, r: number) {
  return { x: (c - 15.5) * BB_PITCH, y: r * BB_PITCH + 1.27 };
}

export type BBHole = { id: string; c: number; r: number; x: number; y: number; strip: string };

/** Terminal hole id "a12", rail hole id "T+3" (the 3rd hole of that rail). */
function makeHoles(): BBHole[] {
  const out: BBHole[] = [];
  for (const L of ROW_LETTERS) {
    const r = ROW_R[L];
    for (let c = 1; c <= BB_COLS; c++) {
      out.push({ id: `${L}${c}`, c, r, ...holeXY(c, r), strip: `col${c}${r > 0 ? "top" : "bot"}` });
    }
  }
  for (const rail of RAILS) {
    RAIL_COLS.forEach((c, i) => out.push({ id: `${rail.id}${i + 1}`, c, r: rail.r, ...holeXY(c, rail.r), strip: `rail${rail.id}` }));
  }
  return out;
}

export const BB_HOLES = makeHoles();
const byId = new Map(BB_HOLES.map((h) => [h.id, h]));
const byGrid = new Map(BB_HOLES.map((h) => [`${h.c},${h.r}`, h]));

export const bbHole = (id: string) => byId.get(id);
export const bbHoleAt = (c: number, r: number) => byGrid.get(`${c},${r}`);

/** Every hole in the same metal strip as `id` (5 for a terminal column half, 25 for a rail). */
export function stripMates(id: string): BBHole[] {
  const h = byId.get(id);
  if (!h) return [];
  return BB_HOLES.filter((o) => o.strip === h.strip);
}

/** Plain-English description of a hole and its strip, for the hover hint. */
export function describeHole(id: string): { title: string; body: string } | null {
  const h = byId.get(id);
  if (!h) return null;
  if (h.strip.startsWith("rail")) {
    const rail = RAILS.find((r) => h.strip === `rail${r.id}`)!;
    const side = rail.id[0] === "T" ? "top" : "bottom";
    return {
      title: `${rail.sign === "+" ? "Plus (+)" : "Minus (−)"} rail, ${side}`,
      body: `All 25 holes along this line are joined inside. Usually you connect it to ${rail.sign === "+" ? "5V" : "GND"} and use it as a power strip.`,
    };
  }
  const top = h.r > 0;
  return {
    title: `Column ${h.c}, row ${h.id[0]}`,
    body: `The 5 holes ${h.c}${top ? "a–e" : "f–j"} are joined by a metal clip inside. The gap in the middle splits the column in two.`,
  };
}

/** Nearest breadboard hole to a board-local point (mm), within `maxDist`. */
export function nearestHole(x: number, y: number, maxDist = 1.4): BBHole | null {
  const c = Math.round(x / BB_PITCH + 15.5);
  const r = Math.round((y - 1.27) / BB_PITCH);
  const h = byGrid.get(`${c},${r}`);
  if (!h) return null;
  return Math.hypot(h.x - x, h.y - y) <= maxDist ? h : null;
}
