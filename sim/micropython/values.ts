/**
 * Python values as the MicroPython interpreter holds them, and how they print.
 *
 * Floats are single precision, as on the Pico's MicroPython port
 * (MICROPY_FLOAT_IMPL_FLOAT): every float result goes through Math.fround.
 * They print with the shortest digits that read back to the same float, the
 * way MicroPython does since v1.26 (py/formatfloat.c, MP_FLOAT_REPR_PREC).
 */
import type { Slot } from "./dict";
import type { Expr, Param, Stmt } from "./parser";

export type Native = (args: Val[], kw: Map<string, Val>, line: number) => Generator<void, Val, void>;

export type Val =
  | { t: "none" }
  | { t: "bool"; v: boolean }
  | { t: "int"; v: number }
  | { t: "float"; v: number }
  | { t: "str"; s: string }
  | { t: "list"; items: Val[] }
  | { t: "tuple"; items: Val[] }
  | { t: "range"; start: number; stop: number; step: number }
  /** A MicroPython dict: its hash table, slot by slot (see dict.ts). */
  | { t: "dict"; slots: Slot[]; used: number }
  /** dict.keys(), .values() or .items(): a live view of the dict. */
  | { t: "view"; kind: "keys" | "values" | "items"; d: Val & { t: "dict" } }
  | { t: "func"; name: string; params: Param[]; defaults: (Val | null)[]; body: Stmt[] | Expr; locals: Set<string>; globals: Set<string>; closure: unknown }
  | { t: "builtin"; name: string; fn: Native }
  | { t: "module"; name: string; attrs: Map<string, Val> }
  | { t: "class"; name: string; attrs: Map<string, Val>; make: Native; exc?: boolean }
  | { t: "obj"; cls: string; data: Record<string, unknown> }
  | { t: "method"; name: string; self: Val; fn: Native }
  | { t: "exc"; type: string; msg: string };

export const NONE: Val = { t: "none" };
export const TRUE: Val = { t: "bool", v: true };
export const FALSE: Val = { t: "bool", v: false };
export const int = (v: number): Val => ({ t: "int", v });
export const float = (v: number): Val => ({ t: "float", v: Math.fround(v) });
export const str = (s: string): Val => ({ t: "str", s });
export const bool = (b: boolean): Val => (b ? TRUE : FALSE);

/** Python's name for a value's type, for error messages. */
export function typeName(v: Val): string {
  switch (v.t) {
    case "none":
      return "NoneType";
    case "func":
      return "function";
    case "builtin":
      return "builtin_function_or_method";
    case "method":
      return "bound_method";
    case "class":
      return "type";
    case "obj":
      return v.cls;
    case "exc":
      return v.type;
    case "view":
      return "dict_view";
    default:
      return v.t;
  }
}

export function truthy(v: Val): boolean {
  switch (v.t) {
    case "none":
      return false;
    case "bool":
      return v.v;
    case "int":
    case "float":
      return v.v !== 0;
    case "str":
      return v.s.length > 0;
    case "list":
    case "tuple":
      return v.items.length > 0;
    case "range":
      return rangeLen(v) > 0;
    case "dict":
      return v.used > 0;
    case "view":
      return v.d.used > 0;
    default:
      return true;
  }
}

const slotsOf = (d: Val & { t: "dict" }) => d.slots.filter((s): s is { k: Val; v: Val } => !!s && s !== "del");

/** What looping over a dict view gives, in the dict's slot order. */
export function viewItems(v: Val & { t: "view" }): Val[] {
  return slotsOf(v.d).map((e) => (v.kind === "keys" ? e.k : v.kind === "values" ? e.v : { t: "tuple", items: [e.k, e.v] }));
}

export function rangeLen(r: { start: number; stop: number; step: number }) {
  const n = r.step > 0 ? Math.ceil((r.stop - r.start) / r.step) : Math.ceil((r.start - r.stop) / -r.step);
  return Math.max(0, n);
}

/** The shortest decimal that reads back to the same single-precision float, Python-style. */
export function floatRepr(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
  if (x === 0) return Object.is(x, -0) ? "-0.0" : "0.0";
  let digits = 9;
  for (let p = 1; p <= 9; p++) {
    if (Math.fround(Number(x.toPrecision(p))) === x) {
      digits = p;
      break;
    }
  }
  const [mant, expS] = Math.abs(x).toExponential(digits - 1).split("e");
  const e = Number(expS);
  const ds = mant.replace(".", "").replace(/0+$/, "") || "0";
  const sign = x < 0 ? "-" : "";
  if (e >= 16 || e < -4) {
    const m = ds.length > 1 ? `${ds[0]}.${ds.slice(1)}` : ds;
    return `${sign}${m}e${e < 0 ? "-" : "+"}${String(Math.abs(e)).padStart(2, "0")}`;
  }
  let out: string;
  if (e >= 0) {
    const whole = ds.slice(0, e + 1).padEnd(e + 1, "0");
    const frac = ds.slice(e + 1);
    out = `${whole}.${frac || "0"}`;
  } else out = `0.${"0".repeat(-e - 1)}${ds}`;
  return sign + out;
}

export function strRepr(s: string): string {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = "";
  for (const c of s) {
    if (c === "\\") out += "\\\\";
    else if (c === q) out += "\\" + q;
    else if (c === "\n") out += "\\n";
    else if (c === "\r") out += "\\r";
    else if (c === "\t") out += "\\t";
    else out += c;
  }
  return q + out + q;
}

export function toStr(v: Val): string {
  switch (v.t) {
    case "str":
      return v.s;
    case "exc":
      return v.msg;
    default:
      return repr(v);
  }
}

export function repr(v: Val, seen = new Set<Val>()): string {
  switch (v.t) {
    case "none":
      return "None";
    case "bool":
      return v.v ? "True" : "False";
    case "int":
      return String(v.v);
    case "float":
      return floatRepr(v.v);
    case "str":
      return strRepr(v.s);
    case "list":
    case "tuple": {
      if (seen.has(v)) return v.t === "list" ? "[...]" : "(...)";
      seen.add(v);
      const inner = v.items.map((x) => repr(x, seen)).join(", ");
      seen.delete(v);
      if (v.t === "list") return `[${inner}]`;
      return v.items.length === 1 ? `(${inner},)` : `(${inner})`;
    }
    case "dict": {
      if (seen.has(v)) return "{...}";
      seen.add(v);
      const inner = slotsOf(v).map((e) => `${repr(e.k, seen)}: ${repr(e.v, seen)}`).join(", ");
      seen.delete(v);
      return `{${inner}}`;
    }
    case "view":
      return `dict_${v.kind}([${viewItems(v).map((x) => repr(x, seen)).join(", ")}])`;
    case "range":
      return v.step === 1 ? `range(${v.start}, ${v.stop})` : `range(${v.start}, ${v.stop}, ${v.step})`;
    case "func":
      return `<function ${v.name}>`;
    case "builtin":
      return `<function ${v.name}>`;
    case "method":
      return `<bound_method ${v.name}>`;
    case "module":
      return `<module '${v.name}'>`;
    case "class":
      return `<class '${v.name}'>`;
    case "exc":
      return `${v.type}(${v.msg ? strRepr(v.msg) : ""})`;
    case "obj": {
      const r = v.data.repr as (() => string) | undefined;
      return r ? r() : `<${v.cls}>`;
    }
  }
}

/** Python's format-spec mini language: [[fill]align][sign][#][0][width][,][.precision][type]. */
export function formatSpec(v: Val, spec: string, fail: (msg: string) => Error): string {
  if (!spec) return toStr(v);
  const m = /^(?:(.)?([<>^=]))?([+\- ])?(#)?(0)?(\d+)?([,_])?(?:\.(\d+))?([bcdeEfFgGnosxX%])?$/.exec(spec);
  if (!m) throw fail(`the format ":${spec}" isn't one this lab understands. Try :.2f for 2 decimals or :5 for a width of 5.`);
  const [, fillC, alignC, sign, alt, zero, widthS, group, precS, type] = m;
  const width = widthS ? Number(widthS) : 0;
  const prec = precS !== undefined ? Number(precS) : undefined;
  let fill = fillC ?? (zero ? "0" : " ");
  let align = alignC ?? (zero ? "=" : v.t === "str" ? "<" : ">");
  const isNum = v.t === "int" || v.t === "float" || v.t === "bool";
  let body: string;
  let neg = false;
  if (!type || type === "s") {
    if (type === "s" && v.t !== "str") throw fail(`the format "s" is for text, but this value is a ${typeName(v)}.`);
    if (isNum && !type) {
      const x = v.t === "bool" ? (v.v ? 1 : 0) : (v as { v: number }).v;
      if (prec !== undefined && v.t === "float") body = gFormat(Math.abs(x), prec || 1, false);
      else body = v.t === "bool" ? (v.v ? "True" : "False") : v.t === "float" ? floatRepr(Math.abs(x)) : String(Math.abs(x));
      neg = x < 0 || Object.is(x, -0);
    } else {
      body = toStr(v);
      if (prec !== undefined) body = body.slice(0, prec);
    }
  } else {
    if (!isNum) throw fail(`the format "${type}" is for numbers, but this value is a ${typeName(v)}.`);
    const x = v.t === "bool" ? (v.v ? 1 : 0) : (v as { v: number }).v;
    neg = x < 0;
    const ax = Math.abs(x);
    switch (type) {
      case "d":
      case "n":
        if (v.t === "float") throw fail(`the format "d" is for whole numbers. Use :.0f to show a float without decimals, or int() first.`);
        body = String(ax);
        break;
      case "b":
      case "o":
      case "x":
      case "X":
        if (v.t === "float") throw fail(`the format "${type}" is for whole numbers.`);
        body = ax.toString({ b: 2, o: 8, x: 16, X: 16 }[type]);
        if (type === "X") body = body.toUpperCase();
        if (alt) body = `0${type}` + body;
        break;
      case "c":
        body = String.fromCharCode(ax);
        break;
      case "f":
      case "F":
        body = ax.toFixed(prec ?? 6);
        break;
      case "e":
      case "E":
        body = expFormat(ax, prec ?? 6);
        if (type === "E") body = body.toUpperCase();
        break;
      case "g":
      case "G":
        body = gFormat(ax, prec ?? 6, !!alt);
        if (type === "G") body = body.toUpperCase();
        break;
      case "%":
        body = (ax * 100).toFixed(prec ?? 6) + "%";
        break;
      default:
        body = String(ax);
    }
  }
  if (group && isNum) {
    const [w, f] = body.split(".");
    body = w.replace(/\B(?=(\d{3})+(?!\d))/g, group) + (f !== undefined ? "." + f : "");
  }
  const signS = isNum ? (neg ? "-" : sign === "+" ? "+" : sign === " " ? " " : "") : "";
  const total = signS.length + body.length;
  if (width <= total) return signS + body;
  const pad = width - total;
  if (fill.length !== 1) fill = " ";
  if (align === "=" && isNum) return signS + fill.repeat(pad) + body;
  if (align === "=") align = ">";
  if (align === "<") return signS + body + fill.repeat(pad);
  if (align === "^") return fill.repeat(Math.floor(pad / 2)) + signS + body + fill.repeat(Math.ceil(pad / 2));
  return fill.repeat(pad) + signS + body;
}

function expFormat(x: number, prec: number) {
  const [m, e] = x.toExponential(prec).split("e");
  const n = Number(e);
  return `${m}e${n < 0 ? "-" : "+"}${String(Math.abs(n)).padStart(2, "0")}`;
}

function gFormat(x: number, prec: number, keepZeros: boolean) {
  const p = Math.max(1, prec);
  if (x === 0) return "0";
  const exp = Number(x.toExponential(p - 1).split("e")[1]);
  let s: string;
  if (exp < -4 || exp >= p) {
    s = expFormat(x, p - 1);
    if (!keepZeros) s = s.replace(/\.?0+e/, "e");
  } else {
    s = x.toFixed(Math.max(0, p - 1 - exp));
    if (!keepZeros && s.includes(".")) s = s.replace(/\.?0+$/, "");
  }
  return s;
}
