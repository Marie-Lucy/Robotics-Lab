/**
 * Dictionaries the way MicroPython keeps them: an open-addressing hash table
 * with linear probing (py/map.c), not CPython's insertion-ordered dict. So a
 * dict prints and loops in the order of its table slots, which depends on the
 * keys' hashes and the table size, exactly as on a Pico.
 *
 * - A {a: 1, b: 2} literal starts with one slot per item (BUILD_MAP n); {} and
 *   dict() start with none.
 * - The table only grows when it is completely full, through the sizes in
 *   hash_allocation_sizes, re-adding the old slots in slot order.
 * - A deleted slot becomes a tombstone, unless the next slot is empty.
 * - Hashes follow the rp2 port: strings use djb2 cut to one byte
 *   (MICROPY_QSTR_BYTES_IN_HASH = 1), small ints hash to themselves, floats
 *   use mp_float_hash. None, tuples and objects hash from memory addresses on
 *   a real Pico, so their order here is a stand-in (see VERIFY.md).
 */
import type { Val } from "./values";

export type Slot = null | "del" | { k: Val; v: Val };
export type Dict = Val & { t: "dict" };

const SIZES = [
  0, 2, 4, 6, 8, 10, 12, 17, 23, 29, 37, 47, 59, 73, 97, 127, 167, 223, 293, 389, 521, 691, 919, 1223, 1627, 2161, 3229, 4831, 7243, 10861,
  16273, 24407, 36607, 54907,
];

export const newDict = (n = 0): Dict => ({ t: "dict", slots: new Array<Slot>(n).fill(null), used: 0 });

/** Thrown for a key that can't be hashed (a list or a dict); the interpreter turns it into a TypeError. */
export class Unhashable extends Error {
  constructor(public type: string) {
    super(type);
  }
}

const enc = new TextEncoder();

/** mp_float_hash for a single-precision float. */
function floatHash(x: number): number {
  const buf = new DataView(new ArrayBuffer(4));
  buf.setFloat32(0, x);
  const bits = buf.getUint32(0);
  const sgn = bits >>> 31;
  const exp = ((bits >>> 23) & 0xff) - 127;
  let val: number;
  if (exp < 0) val = bits | 0;
  else {
    const frc = (bits & 0x7fffff) | 0x800000;
    if (exp <= 23) val = (frc >>> (23 - exp)) ^ (frc & ((1 << (23 - exp)) - 1));
    else if (exp < 31) val = (frc << (exp - 23)) | 0;
    else val = frc;
  }
  if (sgn) val = -val | 0;
  return val;
}

/** The value MicroPython's hash() gives, as the small int it returns (31 bits on rp2). */
export function hashOf(k: Val): number {
  switch (k.t) {
    case "int":
      return k.v;
    case "bool":
      return k.v ? 1 : 0;
    case "float":
      return Number.isInteger(k.v) && Math.abs(k.v) < 2 ** 30 ? k.v : (floatHash(k.v) << 1) >> 1;
    case "str": {
      let h = 5381;
      for (const b of enc.encode(k.s)) h = ((h * 33) ^ b) & 0xff;
      return h || 1;
    }
    case "tuple": {
      let h = 0;
      for (const x of k.items) h = (h + hashOf(x)) | 0;
      return h;
    }
    case "list":
    case "dict":
    case "view":
      throw new Unhashable(k.t === "view" ? "dict_view" : k.t);
    default:
      return 0x2000_0000 + (k.t.length << 4);
  }
}

/** Key equality for dict lookups (1, 1.0 and True are the same key, as in Python). */
export function keyEqual(a: Val, b: Val): boolean {
  if (a === b) return true;
  const num = (v: Val) => (v.t === "int" || v.t === "float" ? v.v : v.t === "bool" ? (v.v ? 1 : 0) : null);
  const x = num(a);
  const y = num(b);
  if (x !== null || y !== null) return x === y;
  if (a.t === "str" && b.t === "str") return a.s === b.s;
  if (a.t === "none" || b.t === "none") return a.t === b.t;
  if (a.t === "tuple" && b.t === "tuple") return a.items.length === b.items.length && a.items.every((v, i) => keyEqual(v, b.items[i]));
  if (a.t === "obj" && b.t === "obj" && a.cls === "Pin" && b.cls === "Pin") return a.data.gpio === b.data.gpio;
  return false;
}

const slotOf = (d: Dict, hash: number) => (hash >>> 0) % d.slots.length;

/** The slot holding this key, or -1. */
export function findSlot(d: Dict, k: Val): number {
  const hash = hashOf(k);
  const n = d.slots.length;
  if (!n) return -1;
  const start = slotOf(d, hash);
  let pos = start;
  for (;;) {
    const s = d.slots[pos];
    if (s === null) return -1;
    if (s !== "del" && keyEqual(s.k, k)) return pos;
    pos = (pos + 1) % n;
    if (pos === start) return -1;
  }
}

export function dictGet(d: Dict, k: Val): Val | undefined {
  const i = findSlot(d, k);
  return i < 0 ? undefined : (d.slots[i] as { v: Val }).v;
}

function grow(d: Dict) {
  const old = d.slots;
  const size = SIZES.find((s) => s >= old.length + 1) ?? old.length * 2 + 1;
  d.slots = new Array<Slot>(size).fill(null);
  d.used = 0;
  for (const s of old) if (s && s !== "del") dictSet(d, s.k, s.v);
}

/** d[k] = v. An existing equal key keeps its original form (x = {True: 1}; x[1] = 2 leaves the key True). */
export function dictSet(d: Dict, k: Val, v: Val) {
  const hash = hashOf(k);
  if (!d.slots.length) grow(d);
  for (;;) {
    const n = d.slots.length;
    const start = slotOf(d, hash);
    let pos = start;
    let avail = -1;
    for (;;) {
      const s = d.slots[pos];
      if (s === null) {
        d.slots[avail >= 0 ? avail : pos] = { k, v };
        d.used++;
        return;
      }
      if (s === "del") {
        if (avail < 0) avail = pos;
      } else if (keyEqual(s.k, k)) {
        s.v = v;
        return;
      }
      pos = (pos + 1) % n;
      if (pos === start) break;
    }
    if (avail >= 0) {
      d.slots[avail] = { k, v };
      d.used++;
      return;
    }
    grow(d);
  }
}

/** Remove a key; returns its value, or undefined when it wasn't there. */
export function dictDelete(d: Dict, k: Val): Val | undefined {
  const i = findSlot(d, k);
  if (i < 0) return undefined;
  const s = d.slots[i] as { v: Val };
  d.used--;
  d.slots[i] = d.slots[(i + 1) % d.slots.length] === null ? null : "del";
  return s.v;
}

/** The entries in slot order: the order a Pico prints and loops through them. */
export function dictEntries(d: Dict): { k: Val; v: Val }[] {
  const out: { k: Val; v: Val }[] = [];
  for (const s of d.slots) if (s && s !== "del") out.push(s);
  return out;
}

/** dict.copy(): the same table, slot for slot. */
export const dictCopy = (d: Dict): Dict => ({ t: "dict", slots: d.slots.map((s) => (s && s !== "del" ? { ...s } : s)), used: d.used });
