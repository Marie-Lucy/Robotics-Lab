/** A problem in the sketch, with the line it is on (1-based). */
export class SketchError extends Error {
  line: number;
  constructor(line: number, message: string) {
    super(message);
    this.line = line;
  }
}

export const SUPPORTED =
  "pinMode, digitalWrite, digitalRead, analogRead, analogWrite, delay, delayMicroseconds, millis, micros, pulseIn, map, constrain, min, max, abs, random, Serial.begin / print / println, and Servo (attach, write, writeMicroseconds, read, detach)";

/** Small edit distance, for "did you mean …?" hints. */
export function closest(name: string, options: Iterable<string>): string | null {
  let best: string | null = null;
  let bestD = 3;
  for (const o of options) {
    if (o.toLowerCase() === name.toLowerCase()) return o;
    const d = lev(name, o);
    if (d < bestD) {
      bestD = d;
      best = o;
    }
  }
  return best;
}

function lev(a: string, b: string) {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 99;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}
