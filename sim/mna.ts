/**
 * A small DC circuit solver (modified nodal analysis).
 *
 * Node 0 is ground. Linear parts: resistors and ideal voltage sources.
 * Non-linear parts use piecewise-linear models and are iterated until every
 * part's assumed state agrees with the solved voltages:
 *   - diode / LED: off (tiny leakage) or on (V = vf + I·rs)
 *   - NPN transistor: off, active (Ic = β·Ib) or saturated (Vce ≈ 0.2 V)
 * This is standard textbook DC analysis: no capacitors or inductors.
 */

export type Elem =
  | { kind: "R"; id: string; a: number; b: number; r: number }
  | { kind: "V"; id: string; p: number; n: number; v: number }
  | { kind: "D"; id: string; a: number; k: number; vf: number; rs: number }
  | { kind: "Q"; id: string; b: number; c: number; e: number; beta: number };

export type DiodeState = "off" | "on";
export type BjtState = "off" | "active" | "sat";

export type Solution = {
  ok: boolean;
  /** Node voltages, index = node. */
  v: number[];
  /** Current through each element, by id. R/D: a→b (a→k); V: out of the + terminal; Q: into the collector. */
  i: Map<string, number>;
  /** Base current for transistors. */
  ib: Map<string, number>;
  states: Map<string, DiodeState | BjtState>;
};

const G_OFF = 1e-9;
const VBE = 0.65;
const RBE = 30;
const VCE_SAT = 0.2;
const R_SAT = 0.5;
/** Very small conductance from every node to ground, so floating nodes don't make the matrix singular. */
const G_MIN = 1e-12;

function solveLinear(A: number[][], z: number[]): number[] | null {
  const n = z.length;
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
    if (Math.abs(A[piv][col]) < 1e-18) return null;
    [A[col], A[piv]] = [A[piv], A[col]];
    [z[col], z[piv]] = [z[piv], z[col]];
    for (let r = col + 1; r < n; r++) {
      const f = A[r][col] / A[col][col];
      if (f === 0) continue;
      for (let k = col; k < n; k++) A[r][k] -= f * A[col][k];
      z[r] -= f * z[col];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = z[r];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k];
    x[r] = s / A[r][r];
  }
  return x;
}

export function solve(nodeCount: number, elems: Elem[], init?: Map<string, DiodeState | BjtState>): Solution {
  const states = new Map<string, DiodeState | BjtState>();
  for (const e of elems) if (e.kind === "D" || e.kind === "Q") states.set(e.id, init?.get(e.id) ?? "off");
  const vsrc = elems.filter((e) => e.kind === "V");
  const N = nodeCount - 1; // unknown node voltages (ground excluded)
  const size = N + vsrc.length;

  let last: number[] = new Array(nodeCount).fill(0);
  let x: number[] | null = null;
  let ok = false;

  for (let iter = 0; iter < 60; iter++) {
    const A = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    const z = new Array<number>(size).fill(0);
    const G = (a: number, b: number, g: number) => {
      if (a > 0) A[a - 1][a - 1] += g;
      if (b > 0) A[b - 1][b - 1] += g;
      if (a > 0 && b > 0) {
        A[a - 1][b - 1] -= g;
        A[b - 1][a - 1] -= g;
      }
    };
    /** Current source of `i` flowing from node a, through the source, into node b. */
    const I = (a: number, b: number, i: number) => {
      if (a > 0) z[a - 1] -= i;
      if (b > 0) z[b - 1] += i;
    };
    /** Norton branch a→b: I = g·(Va − Vb − v0). */
    const branch = (a: number, b: number, g: number, v0: number) => {
      G(a, b, g);
      I(b, a, g * v0);
    };
    for (let n = 1; n < nodeCount; n++) A[n - 1][n - 1] += G_MIN;

    let vi = 0;
    for (const e of elems) {
      if (e.kind === "R") G(e.a, e.b, 1 / Math.max(e.r, 1e-4));
      else if (e.kind === "V") {
        const row = N + vi++;
        if (e.p > 0) {
          A[e.p - 1][row] += 1;
          A[row][e.p - 1] += 1;
        }
        if (e.n > 0) {
          A[e.n - 1][row] -= 1;
          A[row][e.n - 1] -= 1;
        }
        z[row] = e.v;
      } else if (e.kind === "D") {
        if (states.get(e.id) === "on") branch(e.a, e.k, 1 / e.rs, e.vf);
        else G(e.a, e.k, G_OFF);
      } else {
        const s = states.get(e.id) as BjtState;
        G(e.c, e.e, G_OFF);
        if (s === "off") {
          G(e.b, e.e, G_OFF);
          continue;
        }
        const gbe = 1 / RBE;
        branch(e.b, e.e, gbe, VBE);
        if (s === "active") {
          // Ic = β·gbe·(Vb − Ve − VBE), a voltage-controlled current source c→e
          const gm = e.beta * gbe;
          const st = (r: number, c: number, val: number) => {
            if (r > 0 && c > 0) A[r - 1][c - 1] += val;
          };
          st(e.c, e.b, gm);
          st(e.c, e.e, -gm);
          st(e.e, e.b, -gm);
          st(e.e, e.e, gm);
          I(e.e, e.c, gm * VBE); // move the constant part to the right-hand side
        } else branch(e.c, e.e, 1 / R_SAT, VCE_SAT);
      }
    }

    x = solveLinear(A, z);
    if (!x) break;
    const v = [0, ...x.slice(0, N)];
    last = v;

    // check every non-linear part's assumed state against the result
    let changed = false;
    for (const e of elems) {
      if (e.kind === "D") {
        const vd = v[e.a] - v[e.k];
        const s = states.get(e.id);
        const want: DiodeState = s === "on" ? ((vd - e.vf) / e.rs > 0 ? "on" : "off") : vd > e.vf ? "on" : "off";
        if (want !== s) {
          states.set(e.id, want);
          changed = true;
        }
      } else if (e.kind === "Q") {
        const s = states.get(e.id) as BjtState;
        const vbe = v[e.b] - v[e.e];
        const vce = v[e.c] - v[e.e];
        const ib = s === "off" ? 0 : (vbe - VBE) / RBE;
        let want: BjtState = s;
        if (s === "off") want = vbe > VBE ? (vce > VCE_SAT ? "active" : "sat") : "off";
        else if (ib <= 0) want = "off";
        else if (s === "active" && vce < VCE_SAT) want = "sat";
        else if (s === "sat") {
          const ic = (vce - VCE_SAT) / R_SAT;
          if (ic > e.beta * ib) want = "active";
        }
        if (want !== s) {
          states.set(e.id, want);
          changed = true;
        }
      }
    }
    if (!changed) {
      ok = true;
      break;
    }
  }

  const v = last;
  const i = new Map<string, number>();
  const ib = new Map<string, number>();
  let vi = 0;
  for (const e of elems) {
    if (e.kind === "R") i.set(e.id, (v[e.a] - v[e.b]) / Math.max(e.r, 1e-4));
    else if (e.kind === "V") i.set(e.id, x ? -x[N + vi++] : 0);
    else if (e.kind === "D") {
      const vd = v[e.a] - v[e.k];
      i.set(e.id, states.get(e.id) === "on" ? (vd - e.vf) / e.rs : vd * G_OFF);
    } else {
      const s = states.get(e.id) as BjtState;
      const b = s === "off" ? 0 : (v[e.b] - v[e.e] - VBE) / RBE;
      ib.set(e.id, b);
      const vce = v[e.c] - v[e.e];
      i.set(e.id, s === "off" ? 0 : s === "active" ? e.beta * b : (vce - VCE_SAT) / R_SAT);
    }
  }
  return { ok, v, i, ib, states };
}
