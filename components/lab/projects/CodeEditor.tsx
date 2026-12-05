"use client";

import { useMemo, useRef } from "react";

/**
 * A small code editor: a transparent textarea laid exactly over a
 * syntax-highlighted copy of the same text. Both sit in one grid cell, so
 * the box grows with the code and one scroller moves them together.
 */

const KEYWORDS = new Set(["if", "else", "for", "while", "do", "return", "break", "continue", "const", "void", "unsigned", "true", "false"]);
const TYPES = new Set(["int", "long", "float", "double", "byte", "bool", "boolean", "char", "word", "Servo", "uint8_t", "int16_t", "uint16_t", "int32_t", "uint32_t"]);
const CONSTS = new Set(["HIGH", "LOW", "INPUT", "OUTPUT", "INPUT_PULLUP", "A0", "A1", "A2", "A3", "A4", "A5", "LED_BUILTIN", "DEC", "HEX", "BIN", "OCT", "PI"]);

const TOKEN = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|#\s*\w+|\b\d[\w.]*|\b[A-Za-z_]\w*\b)/g;

// MicroPython
const PY_KEYWORDS = new Set([
  "def",
  "return",
  "if",
  "elif",
  "else",
  "for",
  "while",
  "in",
  "not",
  "and",
  "or",
  "is",
  "import",
  "from",
  "as",
  "break",
  "continue",
  "pass",
  "try",
  "except",
  "finally",
  "raise",
  "global",
  "nonlocal",
  "lambda",
  "with",
  "class",
  "del",
  "assert",
  "yield",
]);
const PY_TYPES = new Set(["Pin", "PWM", "ADC", "Timer", "int", "float", "str", "bool", "list", "tuple", "dict", "range"]);
const PY_CONSTS = new Set(["True", "False", "None", "OUT", "IN", "PULL_UP", "PULL_DOWN", "IRQ_RISING", "IRQ_FALLING", "PERIODIC", "ONE_SHOT", "pi", "e"]);
const PY_TOKEN = /(#[^\n]*|"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|\b\d[\w.]*|\b[A-Za-z_]\w*\b)/g;

export type CodeLang = "cpp" | "python";

const COMMENT = "text-[#8fa3b8] italic";

function pyClassFor(tok: string): string | null {
  if (tok.startsWith("#")) return COMMENT;
  if (tok.startsWith('"') || tok.startsWith("'")) return "text-[#F3C79C]";
  if (/^\d/.test(tok)) return "text-[#F0B488]";
  if (PY_KEYWORDS.has(tok)) return "text-[#F472B6]";
  if (PY_TYPES.has(tok)) return "text-[#9cc3ff]";
  if (PY_CONSTS.has(tok)) return "text-[#F0B488]";
  return null;
}

function classFor(tok: string): string | null {
  if (tok.startsWith("//") || tok.startsWith("/*")) return COMMENT;
  if (tok.startsWith('"') || tok.startsWith("'")) return "text-[#F3C79C]";
  if (tok.startsWith("#")) return "text-[#F472B6]";
  if (/^\d/.test(tok)) return "text-[#F0B488]";
  if (KEYWORDS.has(tok)) return "text-[#F472B6]";
  if (TYPES.has(tok)) return "text-[#9cc3ff]";
  if (CONSTS.has(tok)) return "text-[#F0B488]";
  return null;
}

function highlight(src: string, fnNames: (name: string) => boolean, lang: CodeLang) {
  const out: React.ReactNode[] = [];
  let last = 0;
  let k = 0;
  for (const m of src.matchAll(lang === "python" ? PY_TOKEN : TOKEN)) {
    const tok = m[0];
    const i = m.index!;
    if (i > last) out.push(src.slice(last, i));
    const cls = (lang === "python" ? pyClassFor(tok) : classFor(tok)) ?? (fnNames(tok) ? "text-white font-semibold" : null);
    out.push(
      cls ? (
        <span key={k++} className={cls}>
          {tok}
        </span>
      ) : (
        tok
      ),
    );
    last = i + tok.length;
  }
  out.push(src.slice(last));
  return out;
}

export function CodeEditor({
  value,
  onChange,
  errorLine,
  activeLine,
  label,
  lang = "cpp",
}: {
  value: string;
  onChange: (v: string) => void;
  errorLine?: number | null;
  /** The line a running sketch is on (a soft marker). */
  activeLine?: number | null;
  label: string;
  lang?: CodeLang;
}) {
  const ta = useRef<HTMLTextAreaElement>(null);
  const lines = useMemo(() => value.split("\n"), [value]);
  const fns = useMemo(() => {
    const names = new Set<string>();
    for (const m of value.matchAll(/\b([A-Za-z_]\w*)\s*\(/g)) names.add(m[1]);
    return names;
  }, [value]);
  const highlighted = useMemo(
    () =>
      lines.map((line, i) => (
        <span key={i} className={`block min-h-[1lh] px-3 ${i + 1 === errorLine ? "bg-danger/35" : i + 1 === activeLine ? "bg-white/[0.06]" : ""}`}>
          {highlight(line, (n) => fns.has(n) && !KEYWORDS.has(n) && !TYPES.has(n) && !PY_KEYWORDS.has(n) && !PY_TYPES.has(n), lang)}
          {"​"}
        </span>
      )),
    [lines, fns, errorLine, activeLine, lang],
  );

  // Python blocks are set by indentation: 4 spaces per level (PEP 8), and a new block after ":"
  const unit = lang === "python" ? "    " : "  ";
  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const { selectionStart: a, selectionEnd: b } = el;
    if (e.key === "Tab" && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey) {
      // Tab indents; Esc then Tab leaves the editor (the browser handles that once focus moves)
      e.preventDefault();
      const next = value.slice(0, a) + unit + value.slice(b);
      onChange(next);
      requestAnimationFrame(() => ta.current?.setSelectionRange(a + unit.length, a + unit.length));
    } else if (e.key === "Enter" && !e.shiftKey && a === b) {
      // keep the indentation of the line above, and indent after { (C++) or : (Python)
      const lineStart = value.lastIndexOf("\n", a - 1) + 1;
      const before = value.slice(lineStart, a);
      const indent = /^[ \t]*/.exec(before)![0];
      const opens = lang === "python" ? /:\s*(#.*)?$/.test(before) : value[a - 1] === "{";
      const extra = opens ? unit : "";
      e.preventDefault();
      const ins = "\n" + indent + extra;
      onChange(value.slice(0, a) + ins + value.slice(b));
      requestAnimationFrame(() => ta.current?.setSelectionRange(a + ins.length, a + ins.length));
    } else if (e.key === "Escape") {
      el.blur();
    }
  };

  return (
    <div className="max-h-[22rem] overflow-auto rounded-2xl bg-[#0A1D37] font-mono text-base leading-[1.6] lg:text-[12.5px] text-[#dbe6f2] ring-1 ring-navy/40 lg:max-h-[26rem]">
      <div className="flex min-w-max py-3">
        <div aria-hidden className="sticky left-0 z-10 select-none bg-[#0A1D37] pl-3 pr-1 text-right text-[#5d7a92]">
          {lines.map((_, i) => (
            <div key={i} className={i + 1 === errorLine ? "font-bold text-[#ff8fa3]" : ""}>
              {i + 1}
            </div>
          ))}
        </div>
        <div className="grid min-w-0 flex-1">
          <pre aria-hidden className="pointer-events-none m-0 whitespace-pre [grid-area:1/1]">
            {highlighted}
          </pre>
          <textarea
            ref={ta}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onKeyDown}
            aria-label={label}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            wrap="off"
            className="m-0 resize-none overflow-hidden whitespace-pre bg-transparent px-3 text-transparent caret-[#F0B488] outline-none [grid-area:1/1] selection:bg-copper/40 selection:text-transparent"
          />
        </div>
      </div>
    </div>
  );
}
