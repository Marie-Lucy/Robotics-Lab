/**
 * Tokenizer for the small slice of Arduino C++ the lab understands.
 * Handles comments, `#include` and simple `#define NAME value` macros.
 */
import { SketchError } from "./errors";

export type TokKind = "num" | "str" | "char" | "id" | "op" | "eof";

export type Token = {
  kind: TokKind;
  text: string;
  line: number;
  /** Numbers: the value and its C++ type. */
  value?: number;
  numType?: "int" | "uint" | "long" | "ulong" | "float";
};

const OPS = [
  "<<=", ">>=",
  "++", "--", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "==", "!=", "<=", ">=", "&&", "||", "<<", ">>", "::", "->",
  "+", "-", "*", "/", "%", "=", "<", ">", "!", "&", "|", "^", "~", "?", ":", ";", ",", ".", "(", ")", "{", "}", "[", "]",
];

export type Lexed = { tokens: Token[]; includes: { name: string; line: number }[] };

function intType(v: number, hex: boolean, suffix: string): Token["numType"] {
  const u = suffix.includes("u");
  const l = suffix.includes("l");
  if (u && l) return "ulong";
  if (u) return v <= 0xffff ? "uint" : "ulong";
  if (l) return v <= 0x7fffffff ? "long" : "ulong";
  if (v <= 0x7fff) return "int";
  if (hex && v <= 0xffff) return "uint";
  if (v <= 0x7fffffff) return "long";
  return "ulong";
}

export function lex(src: string): Lexed {
  const raw: Token[] = [];
  const includes: Lexed["includes"] = [];
  const macros = new Map<string, Token[]>();
  let i = 0;
  let line = 1;
  let lineStart = true;

  const push = (t: Token, depth = 0) => {
    if (t.kind === "id" && macros.has(t.text)) {
      if (depth > 8) throw new SketchError(t.line, `The #define ${t.text} refers to itself.`);
      for (const m of macros.get(t.text)!) push({ ...m, line: t.line }, depth + 1);
      return;
    }
    raw.push(t);
  };

  while (i < src.length) {
    const c = src[i];
    if (c === "\n") {
      line++;
      i++;
      lineStart = true;
      continue;
    }
    if (c === " " || c === "\t" || c === "\r") {
      i++;
      continue;
    }
    if (c === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      if (end < 0) throw new SketchError(line, "This /* comment never ends. Close it with */.");
      for (let k = i; k < end; k++) if (src[k] === "\n") line++;
      i = end + 2;
      continue;
    }
    if (c === "#" && lineStart) {
      let end = src.indexOf("\n", i);
      if (end < 0) end = src.length;
      const text = src.slice(i, end).replace(/\/\/.*$/, "").trim();
      const inc = text.match(/^#\s*include\s*[<"]([^>"]+)[>"]$/);
      const def = text.match(/^#\s*define\s+([A-Za-z_]\w*)(\(?)\s*(.*)$/);
      if (inc) includes.push({ name: inc[1], line });
      else if (def) {
        if (def[2]) throw new SketchError(line, `#define with ( ) (a function-like macro) isn't supported here. Write a normal function instead.`);
        const body = def[3] ? lex(def[3]).tokens.filter((t) => t.kind !== "eof") : [];
        macros.set(def[1], body);
      } else throw new SketchError(line, `"${text.split(/\s/)[0]}" isn't supported here. Only #include and #define work in this lab.`);
      i = end;
      continue;
    }
    lineStart = false;

    // numbers
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      const m =
        src.slice(i).match(/^0[xX][0-9a-fA-F]+[uUlL]*/) ??
        src.slice(i).match(/^0[bB][01]+[uUlL]*/) ??
        src.slice(i).match(/^(\d+\.\d*|\.\d+|\d+)([eE][+-]?\d+)?[fFuUlL]*/);
      const text = m![0];
      const suffix = text.match(/[uUlLfF]*$/)![0].toLowerCase();
      const body = text.slice(0, text.length - suffix.length);
      let tok: Token;
      if (/^0[xX]/.test(body)) {
        const v = parseInt(body.slice(2), 16);
        tok = { kind: "num", text, line, value: v, numType: intType(v, true, suffix) };
      } else if (/^0[bB]/.test(body)) {
        const v = parseInt(body.slice(2), 2);
        tok = { kind: "num", text, line, value: v, numType: intType(v, true, suffix) };
      } else if (/[.eE]/.test(body) || suffix.includes("f")) {
        tok = { kind: "num", text, line, value: Math.fround(parseFloat(body)), numType: "float" };
      } else {
        if (body.length > 1 && body[0] === "0") {
          const v = parseInt(body, 8);
          if (Number.isNaN(v) || /[89]/.test(body)) throw new SketchError(line, `${body} starts with 0, which C++ reads as an octal number. Leave out the leading 0.`);
          tok = { kind: "num", text, line, value: v, numType: intType(v, true, suffix) };
        } else {
          const v = parseInt(body, 10);
          tok = { kind: "num", text, line, value: v, numType: intType(v, false, suffix) };
        }
      }
      push(tok);
      i += text.length;
      continue;
    }
    // identifiers
    if (/[A-Za-z_]/.test(c)) {
      const m = src.slice(i).match(/^[A-Za-z_]\w*/)!;
      push({ kind: "id", text: m[0], line });
      i += m[0].length;
      continue;
    }
    // strings and chars
    if (c === '"' || c === "'") {
      let j = i + 1;
      let s = "";
      while (j < src.length && src[j] !== c) {
        if (src[j] === "\n") throw new SketchError(line, `This text is missing its closing ${c}.`);
        if (src[j] === "\\") {
          const e = src[j + 1];
          s += e === "n" ? "\n" : e === "t" ? "\t" : e === "r" ? "\r" : e === "0" ? "\0" : e;
          j += 2;
        } else s += src[j++];
      }
      if (j >= src.length) throw new SketchError(line, `This text is missing its closing ${c}.`);
      if (c === "'") {
        if (s.length !== 1) throw new SketchError(line, `Single quotes hold one character, like 'A'. Use double quotes for text: "${s}".`);
        push({ kind: "char", text: s, line, value: s.charCodeAt(0) });
      } else push({ kind: "str", text: s, line });
      i = j + 1;
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) throw new SketchError(line, `The character "${c}" doesn't belong here.`);
    push({ kind: "op", text: op, line });
    i += op.length;
  }
  raw.push({ kind: "eof", text: "end of the sketch", line });
  return { tokens: raw, includes };
}
