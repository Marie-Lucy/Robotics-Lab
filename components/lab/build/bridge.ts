/**
 * Shared, non-reactive state between the HTML parts tray and the 3D build
 * scene. The scene registers `pick` (screen point → board mm) and the
 * footprints it measured from the model; the tray writes the drag pointer.
 * Nothing here triggers React renders, so dragging stays at full frame rate.
 */
export type BoardPoint = { x: number; y: number };
export type Footprint = { cx: number; cy: number; x0: number; x1: number; y0: number; y1: number };

export const bridge = {
  /** Step being dragged, and the pointer in client pixels. */
  drag: null as null | { step: string; clientX: number; clientY: number },
  /** Screen point → board-local mm on the board's top face, or null off the board plane. */
  pick: null as null | ((clientX: number, clientY: number) => BoardPoint | null),
  /** Board mm → client pixels (used by the automated UI checks). */
  project: null as null | ((x: number, y: number) => { x: number; y: number } | null),
  /** Solder joint index → client pixels (automated UI checks). */
  projectJoint: null as null | ((i: number) => { x: number; y: number } | null),
  /** Step id → footprint box in board mm (measured from the model). */
  footprints: new Map<string, Footprint>(),
  /** Board the footprints belong to. */
  board: "" as string,
};

/** Is the drop close enough to the step's footprint? */
export function hits(fp: Footprint, p: BoardPoint) {
  const pad = 4;
  const inBox = p.x >= fp.x0 - pad && p.x <= fp.x1 + pad && p.y >= fp.y0 - pad && p.y <= fp.y1 + pad;
  return inBox || Math.hypot(p.x - fp.cx, p.y - fp.cy) < 7;
}

/** Plain-English nudge from where it was dropped to where it belongs. */
export function hintFor(name: string, fp: Footprint, p: BoardPoint | null) {
  if (!p) return `Drop the ${name} onto the board.`;
  const dx = fp.cx - p.x;
  const dy = fp.cy - p.y;
  const parts: string[] = [];
  if (Math.abs(dy) > 5) parts.push(dy > 0 ? "towards the back edge" : "towards the front edge");
  if (Math.abs(dx) > 5) parts.push(dx > 0 ? "to the right" : "to the left");
  const where = parts.length ? `a bit further ${parts.join(" and ")}` : "a little closer";
  return `Not quite. The ${name} goes ${where}. Its spot is glowing now.`;
}

// Expose to automated browser checks in development builds only.
if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  (window as unknown as { __buildBridge?: typeof bridge }).__buildBridge = bridge;
}
