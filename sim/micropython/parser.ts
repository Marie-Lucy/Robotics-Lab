/**
 * Parses the tokens of a MicroPython program into a syntax tree. Covers the
 * Python that beginner board programs use; anything else gets a friendly
 * SyntaxError that says what to write instead.
 */
import { PyError } from "./errors";
import { lex, type Tok } from "./lexer";

export type Expr =
  | { k: "num"; t: "int" | "float"; v: number; line: number }
  | { k: "str"; s: string; line: number }
  | { k: "fstr"; parts: (string | { e: Expr; spec: string })[]; line: number }
  | { k: "name"; name: string; line: number }
  | { k: "const"; v: true | false | null; line: number }
  | { k: "bin"; op: string; l: Expr; r: Expr; line: number }
  | { k: "unary"; op: string; e: Expr; line: number }
  | { k: "bool"; op: "and" | "or"; l: Expr; r: Expr; line: number }
  | { k: "cmp"; ops: string[]; items: Expr[]; line: number }
  | { k: "ifexp"; c: Expr; a: Expr; b: Expr; line: number }
  | { k: "call"; fn: Expr; args: Expr[]; kw: { name: string; e: Expr }[]; line: number }
  | { k: "attr"; obj: Expr; name: string; line: number }
  | { k: "index"; obj: Expr; idx: Expr; line: number }
  | { k: "slice"; obj: Expr; lo: Expr | null; hi: Expr | null; step: Expr | null; line: number }
  | { k: "list"; items: Expr[]; line: number }
  | { k: "dict"; items: [Expr, Expr][]; line: number }
  | { k: "tuple"; items: Expr[]; line: number }
  | { k: "comp"; e: Expr; target: Expr; iter: Expr; cond: Expr | null; line: number }
  | { k: "lambda"; params: Param[]; body: Expr; line: number };

export type Param = { name: string; def: Expr | null };

export type Stmt =
  | { k: "expr"; e: Expr; line: number }
  | { k: "assign"; targets: Expr[]; value: Expr; line: number }
  | { k: "aug"; target: Expr; op: string; value: Expr; line: number }
  | { k: "if"; branches: { c: Expr; body: Stmt[] }[]; else: Stmt[] | null; line: number }
  | { k: "while"; c: Expr; body: Stmt[]; else: Stmt[] | null; line: number }
  | { k: "for"; target: Expr; iter: Expr; body: Stmt[]; else: Stmt[] | null; line: number }
  | { k: "break"; line: number }
  | { k: "continue"; line: number }
  | { k: "pass"; line: number }
  | { k: "return"; e: Expr | null; line: number }
  | { k: "def"; name: string; params: Param[]; body: Stmt[]; locals: Set<string>; globals: Set<string>; line: number }
  | { k: "global"; names: string[]; line: number }
  | { k: "import"; mods: { mod: string; as: string | null }[]; line: number }
  | { k: "from"; mod: string; names: { name: string; as: string | null }[] | "*"; line: number }
  | {
      k: "try";
      body: Stmt[];
      handlers: { types: Expr | null; as: string | null; body: Stmt[]; line: number }[];
      else: Stmt[] | null;
      finally: Stmt[] | null;
      line: number;
    }
  | { k: "raise"; e: Expr | null; line: number }
  | { k: "assert"; c: Expr; msg: Expr | null; line: number }
  | { k: "del"; targets: Expr[]; line: number };

const AUG = new Set(["+=", "-=", "*=", "/=", "//=", "%=", "**=", "&=", "|=", "^=", ">>=", "<<="]);
const CMP = new Set(["==", "!=", "<", ">", "<=", ">="]);

const show = (t: Tok) => {
  switch (t.kind) {
    case "newline":
      return "the end of the line";
    case "indent":
      return "an indent";
    case "dedent":
      return "the end of the block";
    case "eof":
      return "the end of the program";
    case "int":
    case "float":
      return String(t.v);
    case "str":
      return `"${t.s}"`;
    case "fstr":
      return "an f-string";
    default:
      return `"${t.text}"`;
  }
};

export function parse(src: string): Stmt[] {
  const toks = lex(src);
  let pos = 0;
  const peek = (o = 0) => toks[Math.min(pos + o, toks.length - 1)];
  const next = () => toks[pos++];
  const isOp = (text: string, o = 0) => {
    const t = peek(o);
    return t.kind === "op" && t.text === text;
  };
  const isKw = (text: string, o = 0) => {
    const t = peek(o);
    return t.kind === "kw" && t.text === text;
  };
  const acceptOp = (text: string) => (isOp(text) ? (pos++, true) : false);
  const acceptKw = (text: string) => (isKw(text) ? (pos++, true) : false);
  const err = (line: number, msg: string, type = "SyntaxError") => new PyError(type, line, msg);
  const expectOp = (text: string, what: string) => {
    if (acceptOp(text)) return;
    const t = peek();
    if (text === ")" || text === "]") throw err(t.line, `expected ${text} ${what}, but found ${show(t)}. Check that every ${text === ")" ? "(" : "["} has its closing ${text}.`);
    throw err(t.line, `expected ${text} ${what}, but found ${show(t)}.`);
  };
  const name = (what: string) => {
    const t = next();
    if (t.kind !== "id") throw err(t.line, `expected ${what}, but found ${show(t)}.${t.kind === "kw" ? ` ${t.text} is a Python keyword, so it can't be used as a name.` : ""}`);
    return t.text;
  };

  // ---------------------------------------------------------------- expressions
  function expr(): Expr {
    if (isKw("lambda")) {
      const line = next().line;
      const params: Param[] = [];
      while (!isOp(":")) {
        params.push({ name: name("a parameter name"), def: acceptOp("=") ? ternary() : null });
        if (!acceptOp(",")) break;
      }
      expectOp(":", "after the lambda's parameters");
      return { k: "lambda", params, body: expr(), line };
    }
    return ternary();
  }
  function ternary(): Expr {
    const a = or();
    if (isKw("if")) {
      const line = next().line;
      const c = or();
      if (!acceptKw("else")) throw err(peek().line, "a one-line if needs an else: value_if_true if condition else value_if_false.");
      return { k: "ifexp", c, a, b: ternary(), line };
    }
    return a;
  }
  function or(): Expr {
    let l = and();
    while (isKw("or")) {
      const line = next().line;
      l = { k: "bool", op: "or", l, r: and(), line };
    }
    return l;
  }
  function and(): Expr {
    let l = not();
    while (isKw("and")) {
      const line = next().line;
      l = { k: "bool", op: "and", l, r: not(), line };
    }
    return l;
  }
  function not(): Expr {
    if (isKw("not")) {
      const line = next().line;
      return { k: "unary", op: "not", e: not(), line };
    }
    return compare();
  }
  function compare(): Expr {
    const first = bitor();
    const ops: string[] = [];
    const items = [first];
    for (;;) {
      const t = peek();
      let op: string | null = null;
      if (t.kind === "op" && CMP.has(t.text)) op = t.text;
      else if (isKw("in")) op = "in";
      else if (isKw("not") && isKw("in", 1)) op = "not in";
      else if (isKw("is")) op = isKw("not", 1) ? "is not" : "is";
      else if (t.kind === "op" && t.text === "=" && !isOp("=", 1)) {
        // caught by the statement parser when it matters
        break;
      }
      if (!op) break;
      pos += op.includes(" ") ? 2 : 1;
      ops.push(op);
      items.push(bitor());
    }
    return ops.length ? { k: "cmp", ops, items, line: first.line } : first;
  }
  const binLevel = (ops: string[], sub: () => Expr) => (): Expr => {
    let l = sub();
    for (;;) {
      const t = peek();
      if (t.kind !== "op" || !ops.includes(t.text)) return l;
      pos++;
      l = { k: "bin", op: t.text, l, r: sub(), line: t.line };
    }
  };
  function unary(): Expr {
    const t = peek();
    if (t.kind === "op" && (t.text === "-" || t.text === "+" || t.text === "~")) {
      pos++;
      return { k: "unary", op: t.text, e: unary(), line: t.line };
    }
    return power();
  }
  function power(): Expr {
    const base = postfix();
    if (isOp("**")) {
      const line = next().line;
      return { k: "bin", op: "**", l: base, r: unary(), line };
    }
    return base;
  }
  const term = binLevel(["*", "/", "//", "%", "@"], unary);
  const arith = binLevel(["+", "-"], term);
  const shift = binLevel(["<<", ">>"], arith);
  const bitand = binLevel(["&"], shift);
  const bitxor = binLevel(["^"], bitand);
  const bitor = binLevel(["|"], bitxor);

  function args(line: number): { args: Expr[]; kw: { name: string; e: Expr }[] } {
    const a: Expr[] = [];
    const kw: { name: string; e: Expr }[] = [];
    while (!isOp(")")) {
      if (isOp("*") || isOp("**")) throw err(peek().line, "* and ** in a call aren't supported here. Pass each value on its own.");
      if (peek().kind === "id" && isOp("=", 1)) {
        const n = name("a keyword name");
        pos++;
        if (kw.some((k) => k.name === n)) throw err(line, `${n}= is given twice in this call.`);
        kw.push({ name: n, e: expr() });
      } else {
        if (kw.length) throw err(peek().line, "a plain value can't come after a name=value argument. Put the plain values first.");
        const e = expr();
        if (isKw("for")) a.push(compTail(e, line));
        else a.push(e);
      }
      if (!acceptOp(",")) break;
    }
    if (peek().kind === "newline" || peek().kind === "eof") throw err(line, "this ( is never closed. Add the missing ).");
    expectOp(")", "to close the call");
    return { args: a, kw };
  }
  function compTail(e: Expr, line: number): Expr {
    next(); // for
    const target = targetList();
    if (!acceptKw("in")) throw err(peek().line, "a comprehension needs in: [x for x in items].");
    const iter = or();
    const cond = acceptKw("if") ? or() : null;
    if (isKw("for")) throw err(peek().line, "comprehensions with two for parts aren't supported here. Use two ordinary for loops.");
    return { k: "comp", e, target, iter, cond, line };
  }
  function postfix(): Expr {
    let e = atom();
    for (;;) {
      const t = peek();
      if (t.kind !== "op") return e;
      if (t.text === "(") {
        pos++;
        const a = args(t.line);
        e = { k: "call", fn: e, args: a.args, kw: a.kw, line: t.line };
      } else if (t.text === ".") {
        pos++;
        const nt = next();
        if (nt.kind !== "id" && nt.kind !== "kw") throw err(nt.line, `expected a name after the dot, but found ${show(nt)}.`);
        e = { k: "attr", obj: e, name: nt.text, line: nt.line };
      } else if (t.text === "[") {
        pos++;
        let lo: Expr | null = null;
        if (!isOp(":")) lo = expr();
        if (acceptOp(":")) {
          const hi = isOp("]") || isOp(":") ? null : expr();
          const step = acceptOp(":") && !isOp("]") ? expr() : null;
          expectOp("]", "to close the slice");
          e = { k: "slice", obj: e, lo, hi, step, line: t.line };
        } else {
          if (isOp(",")) throw err(t.line, "indexing with a comma (like a[1, 2]) isn't supported here.");
          expectOp("]", "to close the index");
          e = { k: "index", obj: e, idx: lo!, line: t.line };
        }
      } else return e;
    }
  }
  function atom(): Expr {
    const t = next();
    switch (t.kind) {
      case "int":
        return { k: "num", t: "int", v: t.v, line: t.line };
      case "float":
        return { k: "num", t: "float", v: t.v, line: t.line };
      case "str": {
        let s = t.s;
        // adjacent strings join: "a" "b"
        while (peek().kind === "str") s += (next() as { s: string }).s;
        return { k: "str", s, line: t.line };
      }
      case "fstr":
        return {
          k: "fstr",
          parts: t.parts.map((p) => (typeof p === "string" ? p : { e: subExpr(p.src, p.line), spec: p.spec })),
          line: t.line,
        };
      case "id":
        return { k: "name", name: t.text, line: t.line };
      case "kw":
        if (t.text === "True" || t.text === "False" || t.text === "None") return { k: "const", v: t.text === "None" ? null : t.text === "True", line: t.line };
        if (t.text === "yield" || t.text === "await") throw err(t.line, `${t.text} isn't supported in this lab.`);
        throw err(t.line, `${t.text} is a Python keyword and can't be used here.`);
      case "op":
        if (t.text === "(") {
          if (acceptOp(")")) return { k: "tuple", items: [], line: t.line };
          const first = expr();
          if (isKw("for")) {
            throw err(t.line, "generator expressions ( … for … ) aren't supported here. Use a list: [ … for … ].");
          }
          if (acceptOp(")")) return first;
          const items = [first];
          while (acceptOp(",")) {
            if (isOp(")")) break;
            items.push(expr());
          }
          if (peek().kind === "newline" || peek().kind === "eof") throw err(t.line, "this ( is never closed. Add the missing ).");
          expectOp(")", "to close the brackets");
          return { k: "tuple", items, line: t.line };
        }
        if (t.text === "[") {
          const items: Expr[] = [];
          if (!isOp("]")) {
            const first = expr();
            if (isKw("for")) {
              const c = compTail(first, t.line);
              expectOp("]", "to close the list");
              return c;
            }
            items.push(first);
            while (acceptOp(",")) {
              if (isOp("]")) break;
              items.push(expr());
            }
          }
          if (peek().kind === "newline" || peek().kind === "eof") throw err(t.line, "this [ is never closed. Add the missing ].");
          expectOp("]", "to close the list");
          return { k: "list", items, line: t.line };
        }
        if (t.text === "{") {
          const items: [Expr, Expr][] = [];
          while (!isOp("}")) {
            if (peek().kind === "newline" || peek().kind === "eof") throw err(t.line, "this { is never closed. Add the missing }.");
            if (isOp("**")) throw err(t.line, "**other inside { } isn't supported in this lab. Use d.update(other) instead.");
            const key = expr();
            if (!acceptOp(":")) {
              if (isKw("for")) throw err(t.line, "set comprehensions { … for … } aren't supported in this lab. Use a list: [ … for … ].");
              throw err(t.line, "sets ({1, 2, 3}) aren't supported in this lab. Use a list [1, 2, 3], or write key: value pairs for a dictionary.");
            }
            const value = expr();
            if (isKw("for")) throw err(t.line, "dictionary comprehensions { k: v for … } aren't supported in this lab. Make an empty {} and fill it in a for loop.");
            items.push([key, value]);
            if (!acceptOp(",")) break;
          }
          if (peek().kind === "newline" || peek().kind === "eof") throw err(t.line, "this { is never closed. Add the missing }.");
          expectOp("}", "to close the dictionary");
          return { k: "dict", items, line: t.line };
        }
        if (t.text === ")" || t.text === "]" || t.text === "}")
          throw err(t.line, `there is a ${t.text} without an opening ${t.text === ")" ? "(" : t.text === "]" ? "[" : "{"}.`);
        throw err(t.line, `didn't expect ${show(t)} here.`);
      case "newline":
      case "eof":
        throw err(t.line, "this line ends in the middle of a calculation. Is something missing at the end?");
      default:
        throw err(t.line, `didn't expect ${show(t)} here.`);
    }
  }
  function subExpr(src: string, line: number): Expr {
    const inner = parseExprOnly(src, line);
    return inner;
  }
  /** a, b = … : one expression or a tuple without brackets. */
  function exprList(): Expr {
    const first = expr();
    if (!isOp(",")) return first;
    const items = [first];
    while (acceptOp(",")) {
      if (peek().kind === "newline" || isOp("=") || isOp(")") || peek().kind === "eof") break;
      items.push(expr());
    }
    return { k: "tuple", items, line: first.line };
  }
  /** The target of a for loop: names, possibly a, b. */
  function targetList(): Expr {
    const first = postfix();
    if (!isOp(",")) return first;
    const items = [first];
    while (acceptOp(",")) {
      if (isKw("in")) break;
      items.push(postfix());
    }
    return { k: "tuple", items, line: first.line };
  }
  const checkTarget = (e: Expr, line: number) => {
    if (e.k === "name" || e.k === "attr" || e.k === "index") return;
    if (e.k === "tuple" || e.k === "list") {
      e.items.forEach((x) => checkTarget(x, line));
      return;
    }
    if (e.k === "call") throw err(line, "a function call can't be given a value with =. To set a pin, call it: led.value(1).");
    if (e.k === "cmp" || e.k === "bin") throw err(line, "the left side of = has to be a name. To compare two values, use ==.");
    throw err(line, "the left side of = has to be a name, like x = 5.");
  };

  // ---------------------------------------------------------------- statements
  function block(owner: string, line: number): Stmt[] {
    if (!acceptOp(":")) {
      const t = peek();
      if (t.kind === "op" && t.text === "=") throw err(t.line, `use == to compare in a${owner === "if" || owner === "elif" ? "n" : ""} ${owner}. A single = stores a value.`);
      throw err(t.kind === "newline" ? line : t.line, `missing : at the end of the ${owner} line.`);
    }
    if (peek().kind !== "newline") {
      // simple statements on the same line: if x: y = 1
      return simpleLine();
    }
    next();
    if (peek().kind !== "indent")
      throw err(peek().line, `expected an indented block after the ${owner} on line ${line}. Indent the lines that belong to it by 4 spaces.`, "IndentationError");
    next();
    const body: Stmt[] = [];
    while (peek().kind !== "dedent" && peek().kind !== "eof") body.push(...statement());
    acceptDedent();
    return body;
  }
  function acceptDedent() {
    if (peek().kind === "dedent") next();
  }
  function simpleLine(): Stmt[] {
    const out = [simple()];
    while (acceptOp(";")) {
      if (peek().kind === "newline") break;
      out.push(simple());
    }
    const t = peek();
    if (t.kind !== "newline" && t.kind !== "eof") {
      if (t.kind === "id" || t.kind === "int" || t.kind === "str")
        throw err(t.line, `there is something extra after ${t.kind === "id" ? "this" : "the value"}: ${show(t)}. Is an operator or a comma missing?`);
      throw err(t.line, `didn't expect ${show(t)} here.`);
    }
    next();
    return out;
  }
  function statement(): Stmt[] {
    const t = peek();
    if (t.kind === "indent") throw err(t.line, "unexpected indent. This line is indented more than the line above it, but nothing above opens a block.", "IndentationError");
    if (t.kind === "kw") {
      switch (t.text) {
        case "if":
          return [ifStmt()];
        case "while": {
          next();
          const c = cond("while");
          const body = block("while", t.line);
          const els = isKw("else") ? (next(), block("else", peek().line)) : null;
          return [{ k: "while", c, body, else: els, line: t.line }];
        }
        case "for": {
          next();
          const target = targetList();
          checkTarget(target, t.line);
          if (!acceptKw("in")) throw err(peek().line, "a for loop needs in: for i in range(10):");
          const iter = exprList();
          const body = block("for", t.line);
          const els = isKw("else") ? (next(), block("else", peek().line)) : null;
          return [{ k: "for", target, iter, body, else: els, line: t.line }];
        }
        case "def": {
          next();
          const fname = name("a function name after def");
          if (!acceptOp("(")) throw err(peek().line, `a function needs brackets after its name: def ${fname}():`);
          const params: Param[] = [];
          while (!isOp(")")) {
            if (isOp("*") || isOp("**")) throw err(peek().line, "*args and **kwargs aren't supported here.");
            const p = name("a parameter name");
            if (params.some((x) => x.name === p)) throw err(t.line, `the parameter ${p} appears twice.`);
            const def = acceptOp("=") ? expr() : null;
            if (!def && params.some((x) => x.def)) throw err(t.line, `${p} needs a default value, because a parameter before it has one.`);
            params.push({ name: p, def });
            if (!acceptOp(",")) break;
          }
          expectOp(")", "to close the parameters");
          if (acceptOp("->")) expr();
          const body = block("def", t.line);
          const { locals, globals } = scan(body, params.map((p) => p.name));
          return [{ k: "def", name: fname, params, body, locals, globals, line: t.line }];
        }
        case "try": {
          next();
          const body = block("try", t.line);
          const handlers: { types: Expr | null; as: string | null; body: Stmt[]; line: number }[] = [];
          while (isKw("except")) {
            const hl = next().line;
            let types: Expr | null = null;
            let as: string | null = null;
            if (!isOp(":")) {
              types = expr();
              if (acceptKw("as")) as = name("a name after as");
            }
            handlers.push({ types, as, body: block("except", hl), line: hl });
          }
          const els = handlers.length && isKw("else") ? (next(), block("else", peek().line)) : null;
          const fin = isKw("finally") ? (next(), block("finally", peek().line)) : null;
          if (!handlers.length && !fin) throw err(peek().line, "a try block needs an except: or finally: after it.");
          return [{ k: "try", body, handlers, else: els, finally: fin, line: t.line }];
        }
        case "class":
          throw err(t.line, "classes aren't supported in this lab yet. Use functions and variables instead.");
        case "with":
          throw err(t.line, "with blocks aren't supported in this lab.");
        case "async":
          throw err(t.line, "async code (asyncio) isn't supported in this lab. Use a while True: loop with time.sleep.");
        case "elif":
        case "else":
          throw err(t.line, `this ${t.text} has no if above it at the same indent. Line it up with its if.`);
        case "except":
        case "finally":
          throw err(t.line, `this ${t.text} has no try above it at the same indent.`);
      }
    }
    if (t.kind === "dedent") {
      next();
      return [];
    }
    return simpleLine();
  }
  function cond(owner: string): Expr {
    const c = expr();
    if (isOp("=")) throw err(peek().line, `use == to compare in a ${owner}. A single = stores a value.`);
    return c;
  }
  function ifStmt(): Stmt {
    const t = next();
    const branches = [{ c: cond("if"), body: block("if", t.line) }];
    let els: Stmt[] | null = null;
    for (;;) {
      if (isKw("elif")) {
        const l = next().line;
        branches.push({ c: cond("elif"), body: block("elif", l) });
      } else if (isKw("else")) {
        const l = next().line;
        if (isKw("if")) throw err(l, "write elif instead of else if.");
        els = block("else", l);
        break;
      } else break;
    }
    return { k: "if", branches, else: els, line: t.line };
  }
  function dotted(): string {
    let m = name("a module name");
    while (acceptOp(".")) m += "." + name("a module name");
    return m;
  }
  function simple(): Stmt {
    const t = peek();
    if (t.kind === "kw") {
      switch (t.text) {
        case "pass":
          next();
          return { k: "pass", line: t.line };
        case "break":
          next();
          return { k: "break", line: t.line };
        case "continue":
          next();
          return { k: "continue", line: t.line };
        case "return":
          next();
          return { k: "return", e: peek().kind === "newline" || isOp(";") ? null : exprList(), line: t.line };
        case "global":
        case "nonlocal": {
          next();
          if (t.text === "nonlocal") throw err(t.line, "nonlocal isn't supported here. Use global for values shared between functions.");
          const names = [name("a name after global")];
          while (acceptOp(",")) names.push(name("a name"));
          return { k: "global", names, line: t.line };
        }
        case "import": {
          next();
          const mods: { mod: string; as: string | null }[] = [];
          do {
            const mod = dotted();
            mods.push({ mod, as: acceptKw("as") ? name("a name after as") : null });
          } while (acceptOp(","));
          return { k: "import", mods, line: t.line };
        }
        case "from": {
          next();
          const mod = dotted();
          if (!acceptKw("import")) throw err(peek().line, `expected import after from ${mod}, like from ${mod} import Pin.`);
          if (acceptOp("*")) return { k: "from", mod, names: "*", line: t.line };
          const paren = acceptOp("(");
          const names: { name: string; as: string | null }[] = [];
          do {
            if (paren && isOp(")")) break;
            const n = name("a name to import");
            names.push({ name: n, as: acceptKw("as") ? name("a name after as") : null });
          } while (acceptOp(","));
          if (paren) expectOp(")", "to close the import list");
          return { k: "from", mod, names, line: t.line };
        }
        case "raise":
          next();
          return { k: "raise", e: peek().kind === "newline" ? null : expr(), line: t.line };
        case "assert": {
          next();
          const c = expr();
          return { k: "assert", c, msg: acceptOp(",") ? expr() : null, line: t.line };
        }
        case "del": {
          next();
          const targets = [postfix()];
          while (acceptOp(",")) targets.push(postfix());
          return { k: "del", targets, line: t.line };
        }
      }
    }
    // print "x" (Python 2)
    if (t.kind === "id" && t.text === "print" && (peek(1).kind === "str" || peek(1).kind === "id" || peek(1).kind === "int"))
      throw err(t.line, `print needs brackets in Python 3: print(${peek(1).kind === "str" ? `"${(peek(1) as { s: string }).s}"` : "…"}).`);
    const first = exprList();
    const a = peek();
    if (a.kind === "op" && AUG.has(a.text)) {
      next();
      checkTarget(first, t.line);
      if (first.k === "tuple") throw err(t.line, `${a.text} works on one name at a time.`);
      return { k: "aug", target: first, op: a.text.slice(0, -1), value: exprList(), line: t.line };
    }
    if (a.kind === "op" && a.text === "=") {
      const targets = [first];
      let value: Expr = first;
      while (acceptOp("=")) {
        value = exprList();
        targets.push(value);
      }
      targets.pop();
      targets.forEach((x) => checkTarget(x, t.line));
      return { k: "assign", targets, value, line: t.line };
    }
    if (a.kind === "op" && a.text === ":") throw err(a.line, "didn't expect : here. Only lines starting with if, elif, else, while, for, def or try end with a colon.");
    if (first.k === "name" && (first.name === "If" || first.name === "While" || first.name === "For" || first.name === "Def" || first.name === "Else"))
      throw err(t.line, `Python keywords are lowercase: write ${first.name.toLowerCase()}.`);
    return { k: "expr", e: first, line: t.line };
  }

  const prog: Stmt[] = [];
  while (peek().kind !== "eof") prog.push(...statement());
  return prog;
}

/** Parse the text inside an f-string's { }. */
function parseExprOnly(src: string, line: number): Expr {
  const body = parse(`(${src})\n`);
  const s = body[0];
  if (body.length !== 1 || s.k !== "expr") throw new PyError("SyntaxError", line, `{${src}} in this f-string isn't a value.`);
  const fix = (e: Expr): Expr => ({ ...e, line });
  return fix(s.e);
}

/** Names a function assigns to (its locals) and the ones it declares global. */
function scan(body: Stmt[], params: string[]): { locals: Set<string>; globals: Set<string> } {
  const locals = new Set(params);
  const globals = new Set<string>();
  const target = (e: Expr) => {
    if (e.k === "name") locals.add(e.name);
    else if (e.k === "tuple" || e.k === "list") e.items.forEach(target);
  };
  const walk = (ss: Stmt[]) => {
    for (const s of ss) {
      switch (s.k) {
        case "assign":
          s.targets.forEach(target);
          break;
        case "aug":
          target(s.target);
          break;
        case "for":
          target(s.target);
          walk(s.body);
          if (s.else) walk(s.else);
          break;
        case "while":
          walk(s.body);
          if (s.else) walk(s.else);
          break;
        case "if":
          s.branches.forEach((b) => walk(b.body));
          if (s.else) walk(s.else);
          break;
        case "try":
          walk(s.body);
          s.handlers.forEach((h) => {
            if (h.as) locals.add(h.as);
            walk(h.body);
          });
          if (s.else) walk(s.else);
          if (s.finally) walk(s.finally);
          break;
        case "def":
          locals.add(s.name);
          break;
        case "import":
          s.mods.forEach((m) => locals.add(m.as ?? m.mod.split(".")[0]));
          break;
        case "from":
          if (s.names !== "*") s.names.forEach((n) => locals.add(n.as ?? n.name));
          break;
        case "global":
          s.names.forEach((n) => globals.add(n));
          break;
        case "del":
          s.targets.forEach(target);
          break;
      }
    }
  };
  walk(body);
  for (const g of globals) locals.delete(g);
  return { locals, globals };
}
