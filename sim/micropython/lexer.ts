/**
 * Splits a MicroPython program into tokens, the way Python does: the
 * indentation at the start of each line becomes INDENT / DEDENT tokens, line
 * ends become NEWLINE (except inside brackets), and # starts a comment.
 */
import { PyError } from "./errors";

export type Tok =
  | { kind: "int"; v: number; line: number }
  | { kind: "float"; v: number; line: number }
  | { kind: "str"; s: string; line: number }
  /** f"…": literal pieces and the source text of each {expression}. */
  | { kind: "fstr"; parts: (string | { src: string; spec: string; line: number })[]; line: number }
  | { kind: "id"; text: string; line: number }
  | { kind: "kw"; text: string; line: number }
  | { kind: "op"; text: string; line: number }
  | { kind: "newline"; line: number }
  | { kind: "indent"; line: number }
  | { kind: "dedent"; line: number }
  | { kind: "eof"; line: number };

export const KEYWORDS = new Set([
  "False", "None", "True", "and", "as", "assert", "async", "await", "break", "class", "continue", "def", "del", "elif", "else",
  "except", "finally", "for", "from", "global", "if", "import", "in", "is", "lambda", "nonlocal", "not", "or", "pass", "raise",
  "return", "try", "while", "with", "yield",
]);

const OPS = [
  "**=", "//=", ">>=", "<<=", "...",
  "**", "//", "==", "!=", "<=", ">=", "<<", ">>", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "->", ":=",
  "+", "-", "*", "/", "%", "&", "|", "^", "~", "<", ">", "(", ")", "[", "]", "{", "}", ",", ":", ".", ";", "=", "@",
];

const ESC: Record<string, string> = { n: "\n", t: "\t", r: "\r", "0": "\0", "\\": "\\", "'": "'", '"': '"', "\n": "" };

export function lex(src: string): Tok[] {
  const out: Tok[] = [];
  const indents = [0];
  let depth = 0; // open brackets
  let line = 1;
  let i = 0;
  let atLineStart = true;
  let indentChar: string | null = null;
  const n = src.length;

  while (i < n) {
    if (atLineStart && depth === 0) {
      // measure indentation
      let col = 0;
      let j = i;
      let usedTab = false;
      let usedSpace = false;
      while (j < n && (src[j] === " " || src[j] === "\t")) {
        if (src[j] === "\t") {
          usedTab = true;
          col = (Math.floor(col / 8) + 1) * 8;
        } else {
          usedSpace = true;
          col++;
        }
        j++;
      }
      // blank or comment-only lines don't count
      if (j >= n || src[j] === "\n" || src[j] === "\r" || src[j] === "#") {
        while (j < n && src[j] !== "\n") j++;
        i = j;
        if (i < n) {
          i++;
          line++;
        }
        continue;
      }
      if (usedTab && usedSpace) throw new PyError("TabError", line, "this line mixes tabs and spaces for its indent. Use 4 spaces for each level.");
      if (col > 0) {
        const c = usedTab ? "\t" : " ";
        if (indentChar && indentChar !== c)
          throw new PyError("TabError", line, "the indents mix tabs and spaces. Use 4 spaces for each level everywhere.");
        indentChar = c;
      }
      const top = indents[indents.length - 1];
      if (col > top) {
        indents.push(col);
        out.push({ kind: "indent", line });
      } else if (col < top) {
        while (indents.length && col < indents[indents.length - 1]) {
          indents.pop();
          out.push({ kind: "dedent", line });
        }
        if (indents[indents.length - 1] !== col)
          throw new PyError("IndentationError", line, "this line's indent doesn't match any line above it. Line it up with the block it belongs to.");
      }
      i = j;
      atLineStart = false;
    }

    const c = src[i];
    if (c === "\n") {
      if (depth === 0) {
        out.push({ kind: "newline", line });
        atLineStart = true;
      }
      line++;
      i++;
      continue;
    }
    if (c === " " || c === "\t" || c === "\r" || c === "\f") {
      i++;
      continue;
    }
    if (c === "#") {
      while (i < n && src[i] !== "\n") i++;
      continue;
    }
    if (c === "\\" && (src[i + 1] === "\n" || (src[i + 1] === "\r" && src[i + 2] === "\n"))) {
      i += src[i + 1] === "\r" ? 3 : 2;
      line++;
      continue;
    }

    // numbers
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      let j = i;
      if (c === "0" && /[xXbBoO]/.test(src[i + 1] ?? "")) {
        const base = { x: 16, b: 2, o: 8 }[src[i + 1].toLowerCase() as "x" | "b" | "o"];
        j = i + 2;
        while (j < n && /[0-9a-fA-F_]/.test(src[j])) j++;
        const body = src.slice(i + 2, j).replace(/_/g, "");
        const v = parseInt(body, base);
        if (!body || Number.isNaN(v) || [...body].some((d) => parseInt(d, 16) >= base))
          throw new PyError("SyntaxError", line, `${src.slice(i, j)} isn't a valid number.`);
        out.push({ kind: "int", v, line });
        i = j;
        continue;
      }
      while (j < n && /[0-9_]/.test(src[j])) j++;
      let isFloat = false;
      if (src[j] === "." && !/[a-zA-Z_]/.test(src[j + 1] ?? "")) {
        isFloat = true;
        j++;
        while (j < n && /[0-9_]/.test(src[j])) j++;
      }
      if (/[eE]/.test(src[j] ?? "") && /[0-9+-]/.test(src[j + 1] ?? "")) {
        isFloat = true;
        j += 2;
        while (j < n && /[0-9]/.test(src[j])) j++;
      }
      const text = src.slice(i, j).replace(/_/g, "");
      if (!isFloat && text.length > 1 && text[0] === "0" && /[1-9]/.test(text))
        throw new PyError("SyntaxError", line, `${text} starts with 0. Python doesn't allow leading zeros: write ${String(parseInt(text, 10))}.`);
      out.push(isFloat ? { kind: "float", v: parseFloat(text), line } : { kind: "int", v: parseInt(text, 10), line });
      i = j;
      continue;
    }

    // strings, with optional prefixes r, f, b
    const pre = /^([rRfFbBuU]{0,2})(['"])/.exec(src.slice(i, i + 3));
    if (pre && (pre[1] === "" || /^[a-zA-Z]+$/.test(pre[1]))) {
      const prefix = pre[1].toLowerCase();
      if (prefix.includes("b")) throw new PyError("SyntaxError", line, "bytes (b'…') aren't supported in this lab. Use normal text in quotes.");
      const q = pre[2];
      let j = i + pre[1].length;
      const triple = src.slice(j, j + 3) === q.repeat(3);
      j += triple ? 3 : 1;
      const startLine = line;
      let s = "";
      for (;;) {
        if (j >= n) throw new PyError("SyntaxError", startLine, `this text never ends. Close it with ${triple ? q.repeat(3) : q}.`);
        const ch = src[j];
        if (triple ? src.slice(j, j + 3) === q.repeat(3) : ch === q) {
          j += triple ? 3 : 1;
          break;
        }
        if (ch === "\n") {
          if (!triple) throw new PyError("SyntaxError", startLine, `this text is missing its closing ${q}.`);
          line++;
        }
        if (ch === "\\" && !prefix.includes("r")) {
          const e = src[j + 1];
          if (e === "\n") line++;
          s += ESC[e] ?? "\\" + e;
          j += 2;
          continue;
        }
        s += ch;
        j++;
      }
      if (prefix.includes("f")) out.push({ kind: "fstr", parts: splitF(s, startLine), line: startLine });
      else out.push({ kind: "str", s, line: startLine });
      i = j;
      continue;
    }

    if (/[a-zA-Z_]/.test(c)) {
      let j = i;
      while (j < n && /[a-zA-Z0-9_]/.test(src[j])) j++;
      const text = src.slice(i, j);
      out.push(KEYWORDS.has(text) ? { kind: "kw", text, line } : { kind: "id", text, line });
      i = j;
      continue;
    }

    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) {
      if (c === "'" || c === '"') throw new PyError("SyntaxError", line, `this text is missing its closing ${c}.`);
      if (c === "“" || c === "”" || c === "‘" || c === "’")
        throw new PyError("SyntaxError", line, `${c} is a curly quote, which Python doesn't understand. Type a straight quote " or ' instead.`);
      throw new PyError("SyntaxError", line, `the character "${c}" doesn't belong here.`);
    }
    if (op === "(" || op === "[" || op === "{") depth++;
    if (op === ")" || op === "]" || op === "}") depth = Math.max(0, depth - 1);
    out.push({ kind: "op", text: op, line });
    i += op.length;
  }
  if (out.length && out[out.length - 1].kind !== "newline") out.push({ kind: "newline", line });
  while (indents.length > 1) {
    indents.pop();
    out.push({ kind: "dedent", line });
  }
  out.push({ kind: "eof", line });
  return out;
}

/** Split the body of an f-string into text and {expression[:spec]} pieces. */
function splitF(s: string, line: number): (string | { src: string; spec: string; line: number })[] {
  const parts: (string | { src: string; spec: string; line: number })[] = [];
  let text = "";
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === "{" && s[i + 1] === "{") {
      text += "{";
      i += 2;
    } else if (c === "}" && s[i + 1] === "}") {
      text += "}";
      i += 2;
    } else if (c === "{") {
      let depth = 1;
      let j = i + 1;
      let colon = -1;
      while (j < s.length && depth) {
        if ("([{".includes(s[j])) depth++;
        else if (")]}".includes(s[j])) depth--;
        else if (s[j] === ":" && depth === 1 && colon < 0) colon = j;
        if (depth) j++;
      }
      if (depth) throw new PyError("SyntaxError", line, "an f-string has a { without its closing }.");
      const inner = s.slice(i + 1, colon >= 0 ? colon : j);
      const spec = colon >= 0 ? s.slice(colon + 1, j) : "";
      if (!inner.trim()) throw new PyError("SyntaxError", line, "an f-string has empty braces { }. Put a name or a calculation inside.");
      if (text) parts.push(text);
      text = "";
      parts.push({ src: inner, spec, line });
      i = j + 1;
    } else if (c === "}") {
      throw new PyError("SyntaxError", line, "an f-string has a } without an opening {. Write }} for a literal brace.");
    } else {
      text += c;
      i++;
    }
  }
  if (text) parts.push(text);
  return parts;
}
