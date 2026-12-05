/**
 * Recursive-descent parser for a beginner-sized subset of Arduino C++:
 * global variables and constants, functions, if/else, while, do/while,
 * for, break/continue/return, arrays, the usual operators, casts, and
 * method calls on Serial and Servo objects.
 */
import { SketchError } from "./errors";
import { lex, type Token } from "./lexer";

export type NumT = "bool" | "char" | "byte" | "int" | "uint" | "long" | "ulong" | "float";
export type CType = NumT | "void" | "Servo";

export type Expr =
  | { k: "num"; v: number; t: NumT; line: number }
  | { k: "str"; s: string; line: number }
  | { k: "id"; name: string; line: number }
  | { k: "index"; arr: Expr; idx: Expr; line: number }
  | { k: "call"; name: string; obj?: string; args: Expr[]; line: number }
  | { k: "unary"; op: string; e: Expr; line: number }
  | { k: "incdec"; op: "++" | "--"; prefix: boolean; target: Expr; line: number }
  | { k: "bin"; op: string; l: Expr; r: Expr; line: number }
  | { k: "assign"; op: string; target: Expr; value: Expr; line: number }
  | { k: "cond"; c: Expr; a: Expr; b: Expr; line: number }
  | { k: "cast"; t: NumT; e: Expr; line: number };

export type VarDecl = { name: string; size: Expr | null; isArray: boolean; init: Expr | Expr[] | null; line: number };

export type Stmt =
  | { k: "block"; body: Stmt[]; line: number }
  | { k: "decl"; t: CType; isConst: boolean; vars: VarDecl[]; line: number }
  | { k: "expr"; e: Expr; line: number }
  | { k: "if"; c: Expr; then: Stmt; else: Stmt | null; line: number }
  | { k: "while"; c: Expr; body: Stmt; line: number }
  | { k: "do"; body: Stmt; c: Expr; line: number }
  | { k: "for"; init: Stmt | null; c: Expr | null; step: Expr | null; body: Stmt; line: number }
  | { k: "break"; line: number }
  | { k: "continue"; line: number }
  | { k: "return"; e: Expr | null; line: number }
  | { k: "empty"; line: number };

export type Func = { name: string; ret: CType; params: { t: CType; name: string }[]; body: Stmt & { k: "block" }; line: number };

export type Program = {
  globals: (Stmt & { k: "decl" })[];
  funcs: Map<string, Func>;
  includes: { name: string; line: number }[];
};

const TYPE_WORDS = new Set([
  "const", "static", "volatile", "unsigned", "signed", "short", "long", "int", "char", "bool", "boolean", "byte", "float", "double", "void", "word",
  "uint8_t", "int8_t", "uint16_t", "int16_t", "uint32_t", "int32_t", "size_t", "Servo", "String",
]);

const UNSUPPORTED_WORDS: Record<string, string> = {
  switch: "switch/case isn't supported here yet. Use if / else if instead.",
  case: "switch/case isn't supported here yet. Use if / else if instead.",
  goto: "goto isn't supported here.",
  class: "Classes aren't supported in this lab. Keep to variables and functions.",
  struct: "Structs aren't supported in this lab. Use separate variables instead.",
  enum: "enum isn't supported here. Use const int values instead.",
  typedef: "typedef isn't supported here.",
  sizeof: "sizeof isn't supported here. Write the length of the array as a number.",
  new: "new isn't supported here.",
  delete: "delete isn't supported here.",
  auto: "auto isn't supported here. Write the type, like int or float.",
  template: "Templates aren't supported here.",
};

const BINARY: { ops: string[] }[] = [
  { ops: ["||"] },
  { ops: ["&&"] },
  { ops: ["|"] },
  { ops: ["^"] },
  { ops: ["&"] },
  { ops: ["==", "!="] },
  { ops: ["<", "<=", ">", ">="] },
  { ops: ["<<", ">>"] },
  { ops: ["+", "-"] },
  { ops: ["*", "/", "%"] },
];

const ASSIGN = new Set(["=", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<=", ">>="]);

export function parse(src: string): Program {
  const { tokens, includes } = lex(src);
  let pos = 0;
  const peek = (o = 0) => tokens[Math.min(pos + o, tokens.length - 1)];
  const prev = () => tokens[Math.max(0, pos - 1)];
  const next = () => tokens[pos++];
  const is = (text: string, o = 0) => {
    const t = peek(o);
    return (t.kind === "op" || t.kind === "id") && t.text === text;
  };
  const accept = (text: string) => (is(text) ? (next(), true) : false);
  const show = (t: Token) => (t.kind === "eof" ? "the end of the sketch" : t.kind === "str" ? `"${t.text}"` : `"${t.text}"`);
  const expect = (text: string, what?: string) => {
    if (accept(text)) return;
    if (text === ";") throw new SketchError(prev().line, `Missing ; at the end of this line. Every statement in C++ ends with a semicolon.`);
    if (text === ")" ) throw new SketchError(peek().line, `Expected ) ${what ?? ""} but found ${show(peek())}. Check that every ( has a matching ).`);
    if (text === "}") throw new SketchError(peek().line, `Expected } but found ${show(peek())}. Check that every { has a matching }.`);
    throw new SketchError(peek().line, `Expected ${text} ${what ?? ""} but found ${show(peek())}.`.replace(/\s+/g, " "));
  };
  const ident = (what: string) => {
    const t = next();
    if (t.kind !== "id") throw new SketchError(t.line, `Expected ${what} but found ${show(t)}.`);
    if (UNSUPPORTED_WORDS[t.text]) throw new SketchError(t.line, UNSUPPORTED_WORDS[t.text]);
    return t.text;
  };

  const isTypeStart = (o = 0) => {
    const t = peek(o);
    return t.kind === "id" && TYPE_WORDS.has(t.text);
  };

  /** Reads type words like `const unsigned long`. */
  const parseType = (): { t: CType; isConst: boolean; line: number } => {
    const line = peek().line;
    const words: string[] = [];
    while (isTypeStart()) words.push(next().text);
    const isConst = words.includes("const");
    const w = words.filter((x) => x !== "const" && x !== "static" && x !== "volatile");
    const has = (x: string) => w.includes(x);
    const count = (x: string) => w.filter((y) => y === x).length;
    if (has("String")) throw new SketchError(line, `The String type isn't supported here. Print each piece with its own Serial.print() instead.`);
    if (count("long") > 1) throw new SketchError(line, `long long isn't supported here. Use long (32 bits on the Uno).`);
    let t: CType;
    if (w.length === 0) throw new SketchError(line, `Expected a type like int before this name.`);
    if (has("Servo")) t = "Servo";
    else if (has("void")) t = "void";
    else if (has("float") || has("double")) t = "float";
    else if (has("bool") || has("boolean")) t = "bool";
    else if (has("byte") || has("uint8_t") || (has("unsigned") && has("char"))) t = "byte";
    else if (has("char") || has("int8_t")) t = "char";
    else if (has("uint32_t") || (has("unsigned") && has("long"))) t = "ulong";
    else if (has("long") || has("int32_t")) t = "long";
    else if (has("unsigned") || has("word") || has("uint16_t") || has("size_t")) t = "uint";
    else t = "int";
    return { t, isConst, line };
  };

  // ---------- expressions ----------
  const primary = (): Expr => {
    const t = next();
    if (t.kind === "num") return { k: "num", v: t.value!, t: t.numType!, line: t.line };
    if (t.kind === "char") return { k: "num", v: t.value!, t: "char", line: t.line };
    if (t.kind === "str") {
      let s = t.text;
      while (peek().kind === "str") s += next().text; // "a" "b" joins, as in C
      return { k: "str", s, line: t.line };
    }
    if (t.kind === "op" && t.text === "(") {
      const e = expression();
      expect(")", "to close the bracket");
      return e;
    }
    if (t.kind === "id") {
      if (UNSUPPORTED_WORDS[t.text]) throw new SketchError(t.line, UNSUPPORTED_WORDS[t.text]);
      if (t.text === "true" || t.text === "false") return { k: "num", v: t.text === "true" ? 1 : 0, t: "bool", line: t.line };
      // function-style casts: int(x), float(x), byte(x)
      if (TYPE_WORDS.has(t.text) && is("(")) {
        pos--;
        const { t: ty } = parseType();
        if (ty === "void" || ty === "Servo") throw new SketchError(t.line, `${ty}(…) isn't a conversion you can use here.`);
        expect("(");
        const e = expression();
        expect(")");
        return { k: "cast", t: ty, e, line: t.line };
      }
      if (TYPE_WORDS.has(t.text)) throw new SketchError(t.line, `"${t.text}" is a type. A variable declaration has to start its own statement.`);
      if (is(".") || is("->")) {
        next();
        const prop = ident(`a function name after ${t.text}.`);
        if (!is("(")) throw new SketchError(t.line, `${t.text}.${prop} needs brackets: ${t.text}.${prop}(…).`);
        next();
        return { k: "call", name: prop, obj: t.text, args: args(), line: t.line };
      }
      if (is("::")) throw new SketchError(t.line, `${t.text}:: isn't supported here.`);
      if (is("(")) {
        next();
        return { k: "call", name: t.text, args: args(), line: t.line };
      }
      return { k: "id", name: t.text, line: t.line };
    }
    if (t.kind === "eof") throw new SketchError(t.line, `The sketch ends in the middle of a statement. Is a } or ; missing?`);
    throw new SketchError(t.line, `Didn't expect ${show(t)} here.`);
  };
  const args = (): Expr[] => {
    const out: Expr[] = [];
    if (accept(")")) return out;
    do out.push(assignment());
    while (accept(","));
    expect(")", "after the function's values");
    return out;
  };
  const postfix = (): Expr => {
    let e = primary();
    for (;;) {
      if (is("[")) {
        const line = next().line;
        const idx = expression();
        expect("]", "to close the [");
        e = { k: "index", arr: e, idx, line };
      } else if (is("++") || is("--")) {
        const t = next();
        e = { k: "incdec", op: t.text as "++" | "--", prefix: false, target: e, line: t.line };
      } else return e;
    }
  };
  const unary = (): Expr => {
    const t = peek();
    if (t.kind === "op" && ["!", "-", "+", "~"].includes(t.text)) {
      next();
      return { k: "unary", op: t.text, e: unary(), line: t.line };
    }
    if (t.kind === "op" && (t.text === "++" || t.text === "--")) {
      next();
      return { k: "incdec", op: t.text as "++" | "--", prefix: true, target: unary(), line: t.line };
    }
    if (t.kind === "op" && (t.text === "&" || t.text === "*")) throw new SketchError(t.line, `Pointers (& and * in front of a name) aren't supported here.`);
    // C-style cast: (int) x
    if (t.kind === "op" && t.text === "(" && isTypeStart(1)) {
      next();
      const { t: ty } = parseType();
      expect(")", "after the type");
      if (ty === "void" || ty === "Servo") throw new SketchError(t.line, `(${ty}) isn't a conversion you can use here.`);
      return { k: "cast", t: ty, e: unary(), line: t.line };
    }
    return postfix();
  };
  const binary = (level: number): Expr => {
    if (level >= BINARY.length) return unary();
    let l = binary(level + 1);
    for (;;) {
      const t = peek();
      if (t.kind === "op" && BINARY[level].ops.includes(t.text)) {
        next();
        const r = binary(level + 1);
        l = { k: "bin", op: t.text, l, r, line: t.line };
      } else return l;
    }
  };
  const conditional = (): Expr => {
    const c = binary(0);
    if (is("?")) {
      const line = next().line;
      const a = assignment();
      expect(":", "in the ? : expression");
      const b = assignment();
      return { k: "cond", c, a, b, line };
    }
    return c;
  };
  const assignment = (): Expr => {
    const l = conditional();
    const t = peek();
    if (t.kind === "op" && ASSIGN.has(t.text)) {
      next();
      if (l.k !== "id" && l.k !== "index") throw new SketchError(t.line, `The left side of ${t.text} has to be a variable.`);
      return { k: "assign", op: t.text, target: l, value: assignment(), line: t.line };
    }
    return l;
  };
  const expression = (): Expr => {
    const e = assignment();
    if (is(",")) throw new SketchError(peek().line, `The comma operator isn't supported here. Split this into separate statements.`);
    return e;
  };

  // ---------- statements ----------
  const declRest = (ty: { t: CType; isConst: boolean; line: number }): Stmt & { k: "decl" } => {
    const vars: VarDecl[] = [];
    do {
      const line = peek().line;
      const name = ident("a name for the variable");
      let size: Expr | null = null;
      let isArray = false;
      if (accept("[")) {
        isArray = true;
        if (!is("]")) size = expression();
        expect("]", "after the array size");
        if (is("[")) throw new SketchError(line, `Arrays with two or more dimensions aren't supported here.`);
      }
      let init: VarDecl["init"] = null;
      if (accept("=")) {
        if (accept("{")) {
          if (!isArray) throw new SketchError(line, `{ … } only works for arrays, like int pins[] = {9, 10, 11};`);
          const list: Expr[] = [];
          if (!is("}"))
            do {
              if (is("}")) break;
              list.push(assignment());
            } while (accept(","));
          expect("}", "to close the list");
          init = list;
        } else {
          if (isArray) throw new SketchError(line, `Give an array its values in braces, like {1, 2, 3}.`);
          init = assignment();
        }
      } else if (is("(")) throw new SketchError(line, `Write ${name} = value instead of ${name}(value).`);
      if (ty.t === "void") throw new SketchError(line, `A variable can't be void. Use a type like int.`);
      if (ty.t === "Servo" && (isArray || init)) throw new SketchError(line, `Declare servos one by one, like Servo myServo;`);
      if (isArray && !size && !Array.isArray(init)) throw new SketchError(line, `The array ${name} needs a size or a list of values.`);
      vars.push({ name, size, isArray, init, line });
    } while (accept(","));
    expect(";");
    return { k: "decl", t: ty.t, isConst: ty.isConst, vars, line: ty.line };
  };

  const block = (): Stmt & { k: "block" } => {
    const line = peek().line;
    expect("{", "to start the block");
    const body: Stmt[] = [];
    while (!is("}")) {
      if (peek().kind === "eof") throw new SketchError(line, `This { never gets its closing }.`);
      body.push(statement());
    }
    next();
    return { k: "block", body, line };
  };

  const statement = (): Stmt => {
    const t = peek();
    if (t.kind === "op" && t.text === "{") return block();
    if (t.kind === "op" && t.text === ";") {
      next();
      return { k: "empty", line: t.line };
    }
    if (t.kind === "id") {
      if (UNSUPPORTED_WORDS[t.text]) throw new SketchError(t.line, UNSUPPORTED_WORDS[t.text]);
      switch (t.text) {
        case "if": {
          next();
          expect("(", "after if");
          const c = expression();
          expect(")", "after the if condition");
          const then = statement();
          const els = accept("else") ? statement() : null;
          return { k: "if", c, then, else: els, line: t.line };
        }
        case "else":
          throw new SketchError(t.line, `This else has no if in front of it. Check the braces { } above.`);
        case "while": {
          next();
          expect("(", "after while");
          const c = expression();
          expect(")", "after the while condition");
          return { k: "while", c, body: statement(), line: t.line };
        }
        case "do": {
          next();
          const body = statement();
          if (!accept("while")) throw new SketchError(peek().line, `A do { … } loop ends with while (condition);`);
          expect("(");
          const c = expression();
          expect(")");
          expect(";");
          return { k: "do", body, c, line: t.line };
        }
        case "for": {
          next();
          expect("(", "after for");
          let init: Stmt | null = null;
          if (accept(";")) init = null;
          else if (isTypeStart()) init = declRest(parseType());
          else {
            const e = expression();
            expect(";");
            init = { k: "expr", e, line: t.line };
          }
          const c = is(";") ? null : expression();
          expect(";");
          const step = is(")") ? null : expression();
          expect(")", "to close the for ( … )");
          return { k: "for", init, c, step, body: statement(), line: t.line };
        }
        case "break":
          next();
          expect(";");
          return { k: "break", line: t.line };
        case "continue":
          next();
          expect(";");
          return { k: "continue", line: t.line };
        case "return": {
          next();
          const e = is(";") ? null : expression();
          expect(";");
          return { k: "return", e, line: t.line };
        }
      }
      if (isTypeStart() && !(TYPE_WORDS.has(t.text) && is("(", 1))) return declRest(parseType());
    }
    const e = expression();
    expect(";");
    return { k: "expr", e, line: t.line };
  };

  // ---------- top level ----------
  const globals: Program["globals"] = [];
  const funcs = new Map<string, Func>();
  while (peek().kind !== "eof") {
    if (accept(";")) continue;
    if (!isTypeStart()) {
      const t = peek();
      if (t.kind === "id" && UNSUPPORTED_WORDS[t.text]) throw new SketchError(t.line, UNSUPPORTED_WORDS[t.text]);
      if (t.kind === "id" && is("(", 1))
        throw new SketchError(t.line, `${t.text}(…) is outside any function. Statements go inside setup() { } or loop() { }. Is a { or } in the wrong place?`);
      throw new SketchError(t.line, `Expected a variable or a function here, like int x = 0; or void setup() { }, but found ${show(t)}. Is a } in the wrong place?`);
    }
    const ty = parseType();
    if (peek().kind === "id" && is("(", 1)) {
      const line = peek().line;
      const name = next().text;
      next();
      const params: Func["params"] = [];
      if (!accept(")")) {
        if (is("void") && is(")", 1)) {
          next();
          next();
        } else {
          do {
            const pt = parseType();
            if (is("&")) throw new SketchError(peek().line, `Reference parameters (&) aren't supported here.`);
            params.push({ t: pt.t, name: ident("a parameter name") });
            if (is("[")) throw new SketchError(peek().line, `Array parameters aren't supported here. Use a global array instead.`);
          } while (accept(","));
          expect(")", "after the parameters");
        }
      }
      if (accept(";")) continue; // a prototype
      if (funcs.has(name)) throw new SketchError(line, `The function ${name}() is defined twice.`);
      if (!is("{")) throw new SketchError(peek().line, `Expected { to start the body of ${name}().`);
      funcs.set(name, { name, ret: ty.t, params, body: block(), line });
    } else globals.push(declRest(ty));
  }
  return { globals, funcs, includes };
}
