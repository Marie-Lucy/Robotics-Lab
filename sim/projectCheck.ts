/**
 * Checks a guided project's wiring steps against what is on the breadboard.
 *
 * The check is about connections, not exact holes: a step is done when every
 * group of terminals (Uno pins, power rails and part legs) that the target
 * circuit joins is also joined on the user's breadboard. So an LED moved two
 * columns over, with its wires moved too, still counts. Polarised parts
 * (LED, diode, transistor, sensor, servo) must face the right way;
 * resistors, buttons, motors and potentiometers may be turned around.
 *
 * With the Pico, its pins live in breadboard strips (sim/bench.ts), so a
 * strip that holds a Pico pin is a fixed terminal too, and the Pico's GND
 * pins count as one terminal (they are joined on the board).
 */
import { bbHole } from "./breadboard";
import { legHoles, type PartType, type PlacedPart } from "./parts";
import { netOf, type Wire } from "./simulate";
import { controllerFor, isBoardNet, type BenchBoard } from "./bench";

export type BuildItem = { kind: "part"; part: PlacedPart } | { kind: "wire"; wire: Wire };

/** Leg orders that are electrically the same part. */
const PERMS: Partial<Record<PartType, number[][]>> = {
  resistor: [
    [0, 1],
    [1, 0],
  ],
  ldr: [
    [0, 1],
    [1, 0],
  ],
  motor: [
    [0, 1],
    [1, 0],
  ],
  pot: [
    [0, 1, 2],
    [2, 1, 0],
  ],
  button: [
    [0, 1, 2, 3],
    [1, 0, 3, 2],
    [2, 3, 0, 1],
    [3, 2, 1, 0],
  ],
};

class UF {
  private p = new Map<string, string>();
  find(k: string): string {
    let r = this.p.get(k) ?? k;
    if (r !== k) {
      r = this.find(r);
      this.p.set(k, r);
    }
    return r;
  }
  union(a: string, b: string) {
    const x = this.find(a);
    const y = this.find(b);
    if (x !== y) this.p.set(x, y);
  }
}

/** Joins strips, wires and each part's legs (by key `leg:<id>:<i>`). */
function connectivity(parts: PlacedPart[], wires: Wire[], board: BenchBoard) {
  const uf = new UF();
  const ctrl = controllerFor(board);
  for (const [a, b] of ctrl.joins) uf.union(a, b);
  for (const p of parts) {
    legHoles(p).forEach((h, i) => {
      const n = h ? netOf(h, ctrl) : null;
      if (n) uf.union(`leg:${p.id}:${i}`, n);
    });
    if (p.type === "button") {
      uf.union(`leg:${p.id}:0`, `leg:${p.id}:2`);
      uf.union(`leg:${p.id}:1`, `leg:${p.id}:3`);
    }
  }
  for (const w of wires) {
    const a = netOf(w.a, ctrl);
    const b = netOf(w.b, ctrl);
    if (a && b) uf.union(a, b);
  }
  return uf;
}

const sameKind = (t: PlacedPart, u: PlacedPart) => t.type === u.type && (t.type !== "resistor" || (t.props.ohms ?? 220) === (u.props.ohms ?? 220));

/** Fixed terminals: the board's pins and the four power rails. Other column strips are not terminals. */
function fixedTerminal(hole: string, board: BenchBoard): string | null {
  const n = netOf(hole, controllerFor(board));
  if (!n) return null;
  if (isBoardNet(board, n)) return n;
  const h = bbHole(hole);
  return h && h.strip.startsWith("rail") ? n : null;
}

/** Does the user's circuit contain the first `k` build items? */
export function containsItems(items: BuildItem[], k: number, user: { parts: PlacedPart[]; wires: Wire[] }, board: BenchBoard = "uno"): boolean {
  const tParts = items.slice(0, k).flatMap((x) => (x.kind === "part" ? [x.part] : []));
  const tWires = items.slice(0, k).flatMap((x) => (x.kind === "wire" ? [x.wire] : []));
  const tuf = connectivity(tParts, tWires, board);

  // terminals in play: every target leg, plus the Uno pins and rails the target's wires touch
  const terms = new Set<string>();
  for (const p of tParts)
    legHoles(p).forEach((h, i) => {
      terms.add(`leg:${p.id}:${i}`);
      // a leg pushed straight into a Pico pin's strip must reach that pin
      const n = h ? netOf(h, controllerFor(board)) : null;
      if (n && board !== "uno" && isBoardNet(board, n)) terms.add(n);
    });
  for (const w of tWires)
    for (const h of [w.a, w.b]) {
      const f = fixedTerminal(h, board);
      if (f) terms.add(f);
    }
  const groups = new Map<string, string[]>();
  for (const t of terms) {
    const r = tuf.find(t);
    (groups.get(r) ?? groups.set(r, []).get(r)!).push(t);
  }
  const need = [...groups.values()].filter((g) => g.length > 1);

  const uuf = connectivity(user.parts, user.wires, board);
  const assign = new Map<string, { id: string; perm: number[] }>();
  const mapTerm = (t: string) => {
    if (!t.startsWith("leg:")) return t;
    const [, id, i] = t.split(":");
    const a = assign.get(id);
    return a ? `leg:${a.id}:${a.perm[Number(i)]}` : null;
  };
  const ok = (final: boolean) =>
    need.every((g) => {
      const mapped = g.map(mapTerm);
      if (mapped.some((m) => m === null)) return !final; // a part not chosen yet: decide later
      const root = uuf.find(mapped[0]!);
      return mapped.every((m) => uuf.find(m!) === root);
    });

  const used = new Set<string>();
  const search = (i: number): boolean => {
    if (i === tParts.length) return ok(true);
    const t = tParts[i];
    for (const u of user.parts) {
      if (used.has(u.id) || !sameKind(t, u)) continue;
      for (const perm of PERMS[t.type] ?? [legHoles(t).map((_, j) => j)]) {
        assign.set(t.id, { id: u.id, perm });
        used.add(u.id);
        if (ok(false) && search(i + 1)) return true;
        used.delete(u.id);
        assign.delete(t.id);
      }
    }
    return false;
  };
  return search(0);
}

/** How many build items, in order, are already on the breadboard. */
export function buildProgress(items: BuildItem[], user: { parts: PlacedPart[]; wires: Wire[] }, board: BenchBoard = "uno"): number {
  let k = 0;
  while (k < items.length && containsItems(items, k + 1, user, board)) k++;
  return k;
}
