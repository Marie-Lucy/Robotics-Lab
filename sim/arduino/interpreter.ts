/**
 * Runs a parsed Arduino sketch against the simulated Uno.
 *
 * Time is virtual and counted in microseconds. Every statement costs about a
 * microsecond, built-in functions cost what they take on a 16 MHz Uno
 * (analogRead ≈ 112 µs), delay() moves the clock on, and Serial output is
 * limited by the baud rate through the 64-byte send buffer. The runner
 * resumes the sketch each animation frame up to the real time that has
 * passed, so a delay(1000) really lasts one second.
 *
 * Numbers follow the Uno's C++ rules: int is 16 bits and wraps around,
 * long is 32 bits, double is the same as float, and integer division drops
 * the fraction.
 */
import { closest, SketchError, SUPPORTED } from "./errors";
import { parse, type CType, type Expr, type Func, type NumT, type Program, type Stmt } from "./parser";
import { PWM_PINS, type PinCtl } from "../uno";

export type PinReading = { digital: "HIGH" | "LOW" | "floating" | "between"; analog?: number };

export interface SketchIO {
  /** What the pin sees in the circuit, with the sketch's current pin settings. */
  read(pin: string, pins: Record<string, PinCtl>): PinReading;
  /** An ultrasonic sensor whose Echo is wired to this pin: its Trig pin and echo length, µs. */
  echo(pin: string, pins: Record<string, PinCtl>): { trig: string; micros: number } | null;
}

type Num = { t: NumT; v: number };
type Val = Num | { t: "str"; s: string };

type ServoState = { pin: string | null; us: number; min: number; max: number };
type Var =
  | { kind: "num"; t: NumT; isConst: boolean; v: number; line: number }
  | { kind: "arr"; t: NumT; isConst: boolean; a: number[]; name: string; line: number }
  | { kind: "servo"; s: ServoState; line: number };

type Signal = undefined | "break" | "continue" | { ret: Val | null };

const STMT_US = 1;
const DIGITAL_US = 4;
const ANALOG_READ_US = 112;
const MAX_DEPTH = 48;

/** Wrap a number into a C++ type on the Uno. */
export function wrap(t: NumT, v: number): number {
  if (t === "float") return Math.fround(v);
  if (t === "bool") return v ? 1 : 0;
  if (!Number.isFinite(v)) return 0;
  const x = Math.trunc(v);
  const mod = (m: number) => ((x % m) + m) % m;
  switch (t) {
    case "char": {
      const y = mod(256);
      return y >= 128 ? y - 256 : y;
    }
    case "byte":
      return mod(256);
    case "int": {
      const y = mod(65536);
      return y >= 32768 ? y - 65536 : y;
    }
    case "uint":
      return mod(65536);
    case "long": {
      const y = mod(4294967296);
      return y >= 2147483648 ? y - 4294967296 : y;
    }
    case "ulong":
      return mod(4294967296);
  }
}

const promote = (t: NumT): NumT => (t === "bool" || t === "char" || t === "byte" ? "int" : t);
function common(a: NumT, b: NumT): NumT {
  if (a === "float" || b === "float") return "float";
  const x = promote(a);
  const y = promote(b);
  if (x === y) return x;
  if (x === "ulong" || y === "ulong") return "ulong";
  if (x === "long" || y === "long") return "long";
  return "uint"; // int with unsigned int
}

const num = (t: NumT, v: number): Num => ({ t, v: wrap(t, v) });

/** Arduino's Print::printFloat. */
function printFloat(x: number, digits: number) {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return "inf";
  if (x > 4294967040 || x < -4294967040) return "ovf";
  let out = "";
  if (x < 0) {
    out = "-";
    x = -x;
  }
  let rounding = 0.5;
  for (let i = 0; i < digits; i++) rounding /= 10;
  x += rounding;
  const whole = Math.floor(x);
  let rem = x - whole;
  out += String(whole);
  if (digits > 0) out += ".";
  for (let i = 0; i < digits; i++) {
    rem *= 10;
    const d = Math.floor(rem);
    out += String(d);
    rem -= d;
  }
  return out;
}

const BUILTIN_CONSTS: Record<string, Num> = {
  HIGH: { t: "int", v: 1 },
  LOW: { t: "int", v: 0 },
  INPUT: { t: "int", v: 0 },
  OUTPUT: { t: "int", v: 1 },
  INPUT_PULLUP: { t: "int", v: 2 },
  LED_BUILTIN: { t: "int", v: 13 },
  A0: { t: "byte", v: 14 },
  A1: { t: "byte", v: 15 },
  A2: { t: "byte", v: 16 },
  A3: { t: "byte", v: 17 },
  A4: { t: "byte", v: 18 },
  A5: { t: "byte", v: 19 },
  DEC: { t: "int", v: 10 },
  HEX: { t: "int", v: 16 },
  OCT: { t: "int", v: 8 },
  BIN: { t: "int", v: 2 },
  PI: { t: "float", v: Math.fround(Math.PI) },
  HALF_PI: { t: "float", v: Math.fround(Math.PI / 2) },
  TWO_PI: { t: "float", v: Math.fround(Math.PI * 2) },
};

/** Builtin functions: allowed argument counts. */
const BUILTINS: Record<string, [number, number]> = {
  pinMode: [2, 2],
  digitalWrite: [2, 2],
  digitalRead: [1, 1],
  analogRead: [1, 1],
  analogWrite: [2, 2],
  delay: [1, 1],
  delayMicroseconds: [1, 1],
  millis: [0, 0],
  micros: [0, 0],
  pulseIn: [2, 3],
  pulseInLong: [2, 3],
  map: [5, 5],
  constrain: [3, 3],
  min: [2, 2],
  max: [2, 2],
  abs: [1, 1],
  sq: [1, 1],
  sqrt: [1, 1],
  pow: [2, 2],
  sin: [1, 1],
  cos: [1, 1],
  tan: [1, 1],
  fabs: [1, 1],
  floor: [1, 1],
  ceil: [1, 1],
  round: [1, 1],
  random: [1, 2],
  randomSeed: [1, 1],
};
const SERIAL_METHODS: Record<string, [number, number]> = {
  begin: [1, 2],
  print: [1, 2],
  println: [0, 2],
  available: [0, 0],
  flush: [0, 0],
  end: [0, 0],
};
const SERVO_METHODS: Record<string, [number, number]> = {
  attach: [1, 3],
  write: [1, 1],
  writeMicroseconds: [1, 1],
  read: [0, 0],
  readMicroseconds: [0, 0],
  attached: [0, 0],
  detach: [0, 0],
};
const UNSUPPORTED_CALLS: Record<string, string> = {
  tone: "tone() isn't supported in this lab yet.",
  noTone: "noTone() isn't supported in this lab yet.",
  attachInterrupt: "Interrupts (attachInterrupt) aren't supported in this lab.",
  shiftOut: "shiftOut() isn't supported in this lab.",
  shiftIn: "shiftIn() isn't supported in this lab.",
  analogReference: "analogReference() isn't supported here: the lab always uses the 5 V reference.",
};

const MIN_PULSE = 544;
const MAX_PULSE = 2400;
const DEFAULT_PULSE = 1500;

const longMap = (x: number, a: number, b: number, c: number, d: number, line: number) => {
  if (b === a) throw new SketchError(line, `map() can't work when the "from" range is empty (fromLow equals fromHigh).`);
  return wrap("long", Math.trunc((wrap("long", x - a) * wrap("long", d - c)) / wrap("long", b - a)) + c);
};

// ---------------------------------------------------------------- static checks

type Scope = Map<string, { t: CType; isConst: boolean; isArray: boolean }>;

function check(prog: Program) {
  const hasServoInclude = prog.includes.some((i) => /^Servo\.h$/i.test(i.name));
  for (const inc of prog.includes) {
    if (!/^(Servo|Arduino)\.h$/i.test(inc.name))
      throw new SketchError(inc.line, `The library <${inc.name}> isn't available in this lab. Only <Servo.h> is.`);
  }
  const globals: Scope = new Map();
  const declare = (scope: Scope, name: string, info: { t: CType; isConst: boolean; isArray: boolean }, line: number) => {
    if (scope.has(name)) throw new SketchError(line, `${name} is declared twice.`);
    if (BUILTIN_CONSTS[name] || BUILTINS[name] || name === "Serial")
      throw new SketchError(line, `${name} is already a built-in Arduino name. Pick another name.`);
    scope.set(name, info);
  };
  const lookup = (scopes: Scope[], name: string) => {
    for (let i = scopes.length - 1; i >= 0; i--) {
      const v = scopes[i].get(name);
      if (v) return v;
    }
    return undefined;
  };
  const allNames = (scopes: Scope[]) => [...scopes.flatMap((s) => [...s.keys()]), ...Object.keys(BUILTIN_CONSTS)];

  const expr = (e: Expr, scopes: Scope[]): void => {
    switch (e.k) {
      case "num":
      case "str":
        return;
      case "id": {
        if (BUILTIN_CONSTS[e.name]) return;
        const v = lookup(scopes, e.name);
        if (!v) {
          const near = closest(e.name, allNames(scopes));
          if (e.name === "Serial") throw new SketchError(e.line, `Use Serial with a function, like Serial.println(…).`);
          throw new SketchError(e.line, `${e.name} isn't declared.${near ? ` Names are case-sensitive: did you mean ${near}?` : " Declare it first, like int " + e.name + " = 0;"}`);
        }
        if (v.t === "Servo") throw new SketchError(e.line, `${e.name} is a servo. Use it with a function, like ${e.name}.write(90).`);
        return;
      }
      case "index": {
        if (e.arr.k !== "id") throw new SketchError(e.line, `Only arrays can be indexed with [ ].`);
        const v = lookup(scopes, e.arr.name);
        if (!v) return expr(e.arr, scopes);
        if (!v.isArray) throw new SketchError(e.line, `${e.arr.name} isn't an array, so it can't take [ ].`);
        return expr(e.idx, scopes);
      }
      case "call": {
        e.args.forEach((a) => expr(a, scopes));
        const count = (r: [number, number], label: string) => {
          if (e.args.length < r[0] || e.args.length > r[1])
            throw new SketchError(
              e.line,
              `${label}() takes ${r[0] === r[1] ? r[0] : `${r[0]} to ${r[1]}`} value${r[1] === 1 ? "" : "s"}, but got ${e.args.length}.`,
            );
        };
        if (e.obj) {
          if (e.obj === "Serial") {
            const r = SERIAL_METHODS[e.name];
            if (!r) throw new SketchError(e.line, `Serial.${e.name}() isn't supported here. Use Serial.begin, Serial.print and Serial.println.`);
            return count(r, `Serial.${e.name}`);
          }
          const v = lookup(scopes, e.obj);
          if (!v) {
            const near = closest(e.obj, allNames(scopes));
            throw new SketchError(e.line, `${e.obj} isn't declared.${near ? ` Did you mean ${near}?` : ""}`);
          }
          if (v.t !== "Servo") throw new SketchError(e.line, `${e.obj} is a number, not an object, so ${e.obj}.${e.name}() doesn't exist.`);
          const r = SERVO_METHODS[e.name];
          if (!r) throw new SketchError(e.line, `Servos understand attach, write, writeMicroseconds, read and detach, not ${e.name}().`);
          return count(r, `${e.obj}.${e.name}`);
        }
        const f = prog.funcs.get(e.name);
        if (f) {
          if (e.args.length !== f.params.length)
            throw new SketchError(e.line, `${e.name}() takes ${f.params.length} value${f.params.length === 1 ? "" : "s"}, but got ${e.args.length}.`);
          return;
        }
        if (BUILTINS[e.name]) {
          if (e.args.some((a) => a.k === "str") && e.name !== "random") throw new SketchError(e.line, `${e.name}() needs numbers, not text in quotes.`);
          return count(BUILTINS[e.name], e.name);
        }
        if (UNSUPPORTED_CALLS[e.name]) throw new SketchError(e.line, `${UNSUPPORTED_CALLS[e.name]} This lab understands: ${SUPPORTED}.`);
        const near = closest(e.name, [...Object.keys(BUILTINS), ...prog.funcs.keys()]);
        throw new SketchError(
          e.line,
          near && near !== e.name
            ? `${e.name}() doesn't exist. Did you mean ${near}()? (Names are case-sensitive.)`
            : `${e.name}() isn't supported here. This lab understands: ${SUPPORTED}.`,
        );
      }
      case "unary":
        return expr(e.e, scopes);
      case "incdec":
      case "assign": {
        const target = e.target;
        const name = target.k === "id" ? target.name : target.k === "index" && target.arr.k === "id" ? target.arr.name : null;
        if (!name) throw new SketchError(e.line, `Only variables can be changed.`);
        if (BUILTIN_CONSTS[name]) throw new SketchError(e.line, `${name} is a built-in constant, so it can't be changed.`);
        expr(target, scopes);
        const v = lookup(scopes, name)!;
        if (v.isConst) throw new SketchError(e.line, `${name} is const, so it can't be changed. Remove const where it is declared if it needs to change.`);
        if (v.isArray && target.k === "id") throw new SketchError(e.line, `A whole array can't be assigned at once. Change one item, like ${name}[0] = 1;`);
        if (e.k === "assign") {
          if (e.value.k === "str") throw new SketchError(e.line, `Variables here hold numbers, not text. Print text directly with Serial.print("…").`);
          expr(e.value, scopes);
        }
        return;
      }
      case "bin":
        if ((e.l.k === "str" || e.r.k === "str") && e.op === "+")
          throw new SketchError(e.line, `In C++, + doesn't join text and numbers. Print each piece with its own Serial.print().`);
        if (e.l.k === "str" || e.r.k === "str") throw new SketchError(e.line, `Text in quotes can only be printed, not used in a calculation.`);
        expr(e.l, scopes);
        return expr(e.r, scopes);
      case "cond":
        expr(e.c, scopes);
        expr(e.a, scopes);
        return expr(e.b, scopes);
      case "cast":
        return expr(e.e, scopes);
    }
  };

  const decl = (s: Stmt & { k: "decl" }, scopes: Scope[]) => {
    for (const v of s.vars) {
      if (v.size) expr(v.size, scopes);
      if (Array.isArray(v.init)) v.init.forEach((x) => expr(x, scopes));
      else if (v.init) {
        if (v.init.k === "str") throw new SketchError(v.line, `Variables here hold numbers, not text. Print text directly with Serial.print("…").`);
        expr(v.init, scopes);
      }
      if (s.isConst && !v.init) throw new SketchError(v.line, `const ${v.name} needs a value, like const int ${v.name} = 13;`);
      if (s.t === "Servo" && !hasServoInclude) throw new SketchError(v.line, `To use Servo, add #include <Servo.h> as the first line of the sketch.`);
      declare(scopes[scopes.length - 1], v.name, { t: s.t, isConst: s.isConst, isArray: v.isArray }, v.line);
    }
  };

  const stmt = (s: Stmt, scopes: Scope[], loops: number, fn: Func) => {
    switch (s.k) {
      case "block": {
        const inner = [...scopes, new Map()];
        s.body.forEach((x) => stmt(x, inner, loops, fn));
        return;
      }
      case "decl":
        return decl(s, scopes);
      case "expr":
        return expr(s.e, scopes);
      case "if":
        expr(s.c, scopes);
        stmt(s.then, [...scopes, new Map()], loops, fn);
        if (s.else) stmt(s.else, [...scopes, new Map()], loops, fn);
        return;
      case "while":
      case "do":
        expr(s.c, scopes);
        return stmt(s.body, [...scopes, new Map()], loops + 1, fn);
      case "for": {
        const inner = [...scopes, new Map()];
        if (s.init) stmt(s.init, inner, loops, fn);
        if (s.c) expr(s.c, inner);
        if (s.step) expr(s.step, inner);
        return stmt(s.body, [...inner, new Map()], loops + 1, fn);
      }
      case "break":
      case "continue":
        if (!loops) throw new SketchError(s.line, `${s.k} only works inside a loop (for, while or do).`);
        return;
      case "return":
        if (s.e) {
          if (fn.ret === "void") throw new SketchError(s.line, `${fn.name}() is void, so its return can't give back a value.`);
          expr(s.e, scopes);
        } else if (fn.ret !== "void") throw new SketchError(s.line, `${fn.name}() has to return a value.`);
        return;
      case "empty":
        return;
    }
  };

  for (const g of prog.globals) decl(g, [globals]);
  for (const name of ["setup", "loop"]) {
    const f = prog.funcs.get(name);
    if (!f) throw new SketchError(1, `Every Arduino sketch needs a ${name}() function: void ${name}() { … }`);
    if (f.params.length || f.ret !== "void") throw new SketchError(f.line, `${name} has to be written exactly as void ${name}() with nothing in the brackets.`);
  }
  for (const f of prog.funcs.values()) {
    if (BUILTINS[f.name]) throw new SketchError(f.line, `${f.name} is already an Arduino function. Give yours another name.`);
    const scope: Scope = new Map();
    for (const p of f.params) {
      if (p.t === "Servo" || p.t === "void") throw new SketchError(f.line, `A parameter can't be of type ${p.t}.`);
      declare(scope, p.name, { t: p.t, isConst: false, isArray: false }, f.line);
    }
    stmt(f.body, [globals, scope], 0, f);
  }
}

// ---------------------------------------------------------------- runtime

export type SketchStatus = "running" | "error";

export class Sketch {
  /** Virtual time since reset, µs. */
  t = 0;
  ops = 0;
  deadline = 0;
  budget = 0;
  /** What each pin is doing, for the simulator. */
  pins: Record<string, PinCtl> = {};
  /** Bumped every time a pin setting changes. */
  pinVersion = 0;
  /** Lines printed to the Serial Monitor. */
  serial: string[] = [];
  serialPartial = "";
  serialVersion = 0;
  /** Friendly notes about things that work differently than the writer probably meant. */
  notes: string[] = [];
  error: SketchError | null = null;
  /** Line of the statement running now. */
  line = 0;

  private prog: Program;
  private io: SketchIO;
  private gen: Generator<void, void, void>;
  private globals = new Map<string, Var>();
  private frames: Map<string, Var>[][] = [];
  private depth = 0;
  private dir: Record<string, boolean> = {}; // true = output
  private port: Record<string, boolean> = {};
  private pwm: Record<string, number> = {};
  private servos: ServoState[] = [];
  private baud = 0;
  private txFreeAt = 0;
  private trigRise: Record<string, number> = {};
  private trigFall: Record<string, number> = {};
  private seed = 1;
  private noted = new Set<string>();

  constructor(source: string, io: SketchIO) {
    this.prog = parse(source);
    check(this.prog);
    this.io = io;
    this.gen = this.main();
  }

  /** Run until virtual time reaches `untilMicros` or `maxOps` statements have run. */
  step(untilMicros: number, maxOps = 12000): SketchStatus {
    if (this.error) return "error";
    if (this.t > untilMicros) return "running";
    this.deadline = untilMicros;
    this.budget = this.ops + maxOps;
    try {
      this.gen.next();
    } catch (e) {
      this.error = e instanceof SketchError ? e : new SketchError(this.line, `Something went wrong running the sketch: ${(e as Error).message}`);
      return "error";
    }
    return "running";
  }

  private note(key: string, text: string) {
    if (this.noted.has(key)) return;
    this.noted.add(key);
    this.notes.push(text);
  }

  // ---- pins
  private pinName(v: number, line: number, fn: string): string {
    const n = Math.trunc(v);
    if (n >= 0 && n <= 13) return `D${n}`;
    if (n >= 14 && n <= 19) return `A${n - 14}`;
    throw new SketchError(line, `${fn}(): there is no pin ${n} on the Uno. Use 0 to 13, or A0 to A5.`);
  }
  private updatePin(pin: string) {
    const servo = this.servos.find((s) => s.pin === pin);
    let ctl: PinCtl;
    if (servo) ctl = { mode: "servo", angle: ((servo.us - MIN_PULSE) / (MAX_PULSE - MIN_PULSE)) * 180 };
    else if (this.dir[pin]) {
      const d = this.pwm[pin];
      ctl = d !== undefined ? { mode: "pwm", duty: d / 255 } : { mode: "output", high: !!this.port[pin] };
    } else ctl = this.port[pin] ? { mode: "pullup" } : { mode: "input" };
    const old = this.pins[pin];
    if (JSON.stringify(old ?? { mode: "input" }) === JSON.stringify(ctl)) return;
    this.pins = { ...this.pins, [pin]: ctl };
    this.pinVersion++;
  }
  private setPort(pin: string, high: boolean) {
    if (this.port[pin] === high) return;
    this.port[pin] = high;
    if (this.dir[pin]) {
      if (high) this.trigRise[pin] = this.t;
      else if (this.trigRise[pin] !== undefined && this.t - this.trigRise[pin] >= 10) this.trigFall[pin] = this.t;
    }
  }

  // ---- serial
  private serialOut(text: string) {
    if (!this.baud) {
      this.note("serial", "Nothing reaches the Serial Monitor until Serial.begin(9600); runs in setup().");
      return;
    }
    // the Uno sends one character every 10 bits; a 64-byte buffer lets short prints return at once
    const charUs = 10_000_000 / this.baud;
    const queued = Math.max(0, this.txFreeAt - this.t) / charUs;
    const over = queued + text.length - 64;
    if (over > 0) this.t += over * charUs;
    this.txFreeAt = Math.max(this.t, this.txFreeAt) + text.length * charUs;
    const all = this.serialPartial + text;
    const parts = all.split("\n");
    this.serialPartial = parts.pop()!;
    for (const p of parts) this.serial.push(p.replace(/\r$/, ""));
    if (this.serial.length > 400) this.serial.splice(0, this.serial.length - 300);
    this.serialVersion++;
  }
  private format(v: Val, fmt: Num | null, line: number): string {
    if (v.t === "str") return v.s;
    if (v.t === "float") return printFloat(v.v, fmt ? Math.max(0, Math.trunc(fmt.v)) : 2);
    if (v.t === "char" && !fmt) return String.fromCharCode(v.v & 0xff);
    const base = fmt ? Math.trunc(fmt.v) : 10;
    if (![2, 8, 10, 16].includes(base)) throw new SketchError(line, `Serial.print can show numbers in DEC, HEX, OCT or BIN.`);
    if (base === 10) return String(v.v);
    const u = v.v < 0 ? wrap("ulong", v.v) : v.v;
    return u.toString(base).toUpperCase();
  }

  // ---- variables
  private findVar(name: string): Var | undefined {
    const frame = this.frames[this.frames.length - 1];
    if (frame)
      for (let i = frame.length - 1; i >= 0; i--) {
        const v = frame[i].get(name);
        if (v) return v;
      }
    return this.globals.get(name);
  }

  private *declare(s: Stmt & { k: "decl" }, into: Map<string, Var>) {
    for (const d of s.vars) {
      if (s.t === "Servo") {
        into.set(d.name, { kind: "servo", s: { pin: null, us: DEFAULT_PULSE, min: MIN_PULSE, max: MAX_PULSE }, line: d.line });
        continue;
      }
      const t = s.t as NumT;
      if (d.isArray) {
        const list = Array.isArray(d.init) ? d.init : [];
        let size = list.length;
        if (d.size) {
          const sv = yield* this.evalNum(d.size);
          size = Math.trunc(sv.v);
          if (size <= 0) throw new SketchError(d.line, `The array ${d.name} needs a size of at least 1.`);
          if (list.length > size) throw new SketchError(d.line, `The array ${d.name} has room for ${size} values, but the list has ${list.length}.`);
        }
        const bytes = size * (t === "long" || t === "ulong" || t === "float" ? 4 : t === "int" || t === "uint" ? 2 : 1);
        if (bytes > 1500) throw new SketchError(d.line, `The array ${d.name} would need ${bytes} bytes, but the Uno only has 2048 bytes of memory for everything.`);
        const a = new Array(size).fill(0);
        for (let i = 0; i < list.length; i++) a[i] = wrap(t, (yield* this.evalNum(list[i])).v);
        into.set(d.name, { kind: "arr", t, isConst: s.isConst, a, name: d.name, line: d.line });
      } else {
        const v = d.init && !Array.isArray(d.init) ? wrap(t, (yield* this.evalNum(d.init as Expr)).v) : 0;
        into.set(d.name, { kind: "num", t, isConst: s.isConst, v, line: d.line });
      }
    }
  }

  // ---- program
  private *main(): Generator<void, void, void> {
    yield* this.declareGlobals();
    const setup = this.prog.funcs.get("setup")!;
    const loop = this.prog.funcs.get("loop")!;
    yield* this.callUser(setup, []);
    for (;;) {
      this.ops++;
      this.t += STMT_US;
      if (this.t > this.deadline || this.ops > this.budget) yield;
      yield* this.callUser(loop, []);
    }
  }
  private *declareGlobals() {
    for (const g of this.prog.globals) yield* this.declare(g, this.globals);
  }

  private *callUser(f: Func, args: Val[]): Generator<void, Val | null, void> {
    if (this.depth >= MAX_DEPTH)
      throw new SketchError(f.line, `Too many functions are calling each other (does ${f.name}() call itself forever?). The Uno would run out of memory.`);
    const scope = new Map<string, Var>();
    f.params.forEach((p, i) => {
      const a = args[i];
      if (a.t === "str") throw new SketchError(f.line, `${f.name}() needs a number for ${p.name}, not text.`);
      scope.set(p.name, { kind: "num", t: p.t as NumT, isConst: false, v: wrap(p.t as NumT, a.v), line: f.line });
    });
    this.depth++;
    this.frames.push([scope]);
    try {
      const sig = yield* this.exec(f.body);
      if (sig && typeof sig === "object") {
        if (f.ret === "void" || f.ret === "Servo" || !sig.ret || sig.ret.t === "str") return null;
        return num(f.ret, sig.ret.v);
      }
      return f.ret === "void" ? null : num(f.ret as NumT, 0);
    } finally {
      this.frames.pop();
      this.depth--;
    }
  }

  private *exec(s: Stmt): Generator<void, Signal, void> {
    if (s.k !== "block") {
      this.line = s.line;
      this.ops++;
      this.t += STMT_US;
      if (this.t > this.deadline || this.ops > this.budget) yield;
    }
    switch (s.k) {
      case "block": {
        const frame = this.frames[this.frames.length - 1];
        frame.push(new Map());
        try {
          for (const x of s.body) {
            const sig = yield* this.exec(x);
            if (sig) return sig;
          }
        } finally {
          frame.pop();
        }
        return undefined;
      }
      case "decl": {
        const frame = this.frames[this.frames.length - 1];
        yield* this.declare(s, frame[frame.length - 1]);
        return undefined;
      }
      case "expr":
        yield* this.eval(s.e);
        return undefined;
      case "if":
        if ((yield* this.evalNum(s.c)).v) return yield* this.scoped(s.then);
        if (s.else) return yield* this.scoped(s.else);
        return undefined;
      case "while":
        while ((yield* this.evalNum(s.c)).v) {
          const sig = yield* this.scoped(s.body);
          if (sig === "break") break;
          if (sig && sig !== "continue") return sig;
          yield* this.tick();
        }
        return undefined;
      case "do":
        do {
          const sig = yield* this.scoped(s.body);
          if (sig === "break") break;
          if (sig && sig !== "continue") return sig;
          yield* this.tick();
        } while ((yield* this.evalNum(s.c)).v);
        return undefined;
      case "for": {
        const frame = this.frames[this.frames.length - 1];
        frame.push(new Map());
        try {
          if (s.init) yield* this.exec(s.init);
          while (!s.c || (yield* this.evalNum(s.c)).v) {
            const sig = yield* this.scoped(s.body);
            if (sig === "break") break;
            if (sig && sig !== "continue") return sig;
            if (s.step) yield* this.eval(s.step);
            yield* this.tick();
          }
        } finally {
          frame.pop();
        }
        return undefined;
      }
      case "break":
        return "break";
      case "continue":
        return "continue";
      case "return":
        return { ret: s.e ? yield* this.eval(s.e) : null };
      case "empty":
        return undefined;
    }
  }
  /** Each loop pass costs a little time, so empty loops can't hang the page. */
  private *tick() {
    this.ops++;
    this.t += STMT_US;
    if (this.t > this.deadline || this.ops > this.budget) yield;
  }
  private *scoped(s: Stmt): Generator<void, Signal, void> {
    if (s.k === "block") return yield* this.exec(s);
    const frame = this.frames[this.frames.length - 1];
    frame.push(new Map());
    try {
      return yield* this.exec(s);
    } finally {
      frame.pop();
    }
  }

  // ---- expressions
  private *evalNum(e: Expr): Generator<void, Num, void> {
    const v = yield* this.eval(e);
    if (v.t === "str") throw new SketchError(e.line, `Text in quotes can only be printed, not used as a number.`);
    return v;
  }

  private *target(e: Expr): Generator<void, { get: () => Num; set: (v: number) => Num }, void> {
    if (e.k === "id") {
      const v = this.findVar(e.name);
      if (!v || v.kind !== "num") throw new SketchError(e.line, `${e.name} can't be changed here.`);
      if (v.isConst) throw new SketchError(e.line, `${e.name} is const, so it can't be changed.`);
      return {
        get: () => ({ t: v.t, v: v.v }),
        set: (x: number) => {
          v.v = wrap(v.t, x);
          return { t: v.t, v: v.v };
        },
      };
    }
    if (e.k === "index" && e.arr.k === "id") {
      const v = this.findVar(e.arr.name);
      if (!v || v.kind !== "arr") throw new SketchError(e.line, `${e.arr.name} isn't an array.`);
      if (v.isConst) throw new SketchError(e.line, `${e.arr.name} is const, so it can't be changed.`);
      const i = this.index(v, (yield* this.evalNum(e.idx)).v, e.line);
      return {
        get: () => ({ t: v.t, v: v.a[i] }),
        set: (x: number) => {
          v.a[i] = wrap(v.t, x);
          return { t: v.t, v: v.a[i] };
        },
      };
    }
    throw new SketchError(e.line, `Only variables can be changed.`);
  }
  private index(v: Var & { kind: "arr" }, raw: number, line: number) {
    const i = Math.trunc(raw);
    if (i < 0 || i >= v.a.length)
      throw new SketchError(
        line,
        `${v.name}[${i}] is outside the array: ${v.name} has ${v.a.length} item${v.a.length === 1 ? "" : "s"}, numbered 0 to ${v.a.length - 1}. On a real board this reads or overwrites random memory.`,
      );
    return i;
  }

  private arith(op: string, a: Num, b: Num, line: number): Num {
    const t = common(a.t, b.t);
    const x = wrap(t, a.v);
    const y = wrap(t, b.v);
    switch (op) {
      case "+":
        return num(t, x + y);
      case "-":
        return num(t, x - y);
      case "*":
        return num(t, t === "float" ? x * y : Number(BigInt(x) * BigInt(y) % BigInt(4294967296)));
      case "/":
        if (t === "float") return num(t, x / y);
        if (y === 0) throw new SketchError(line, `Division by zero. A whole number can't be divided by 0.`);
        return num(t, Math.trunc(x / y));
      case "%":
        if (t === "float") throw new SketchError(line, `% only works on whole numbers (int, long), not on float.`);
        if (y === 0) throw new SketchError(line, `% by zero. A whole number can't be divided by 0.`);
        return num(t, x % y);
      case "&":
      case "|":
      case "^":
      case "<<":
      case ">>": {
        if (t === "float") throw new SketchError(line, `${op} only works on whole numbers, not on float.`);
        const st = op === "<<" || op === ">>" ? promote(a.t) : t;
        const ux = wrap(st, a.v);
        if (op === "<<") return num(st, ux * 2 ** Math.min(32, y));
        if (op === ">>") return num(st, Math.floor(ux / 2 ** Math.min(32, y)));
        const bx = BigInt.asUintN(32, BigInt(x));
        const by = BigInt.asUintN(32, BigInt(y));
        const r = op === "&" ? bx & by : op === "|" ? bx | by : bx ^ by;
        return num(t, Number(r));
      }
      case "==":
        return { t: "bool", v: x === y ? 1 : 0 };
      case "!=":
        return { t: "bool", v: x !== y ? 1 : 0 };
      case "<":
        return { t: "bool", v: x < y ? 1 : 0 };
      case "<=":
        return { t: "bool", v: x <= y ? 1 : 0 };
      case ">":
        return { t: "bool", v: x > y ? 1 : 0 };
      case ">=":
        return { t: "bool", v: x >= y ? 1 : 0 };
    }
    throw new SketchError(line, `The operator ${op} isn't supported here.`);
  }

  private *eval(e: Expr): Generator<void, Val, void> {
    switch (e.k) {
      case "num":
        return { t: e.t, v: e.v };
      case "str":
        return { t: "str", s: e.s };
      case "id": {
        const c = BUILTIN_CONSTS[e.name];
        if (c) return c;
        const v = this.findVar(e.name);
        if (!v) throw new SketchError(e.line, `${e.name} isn't declared here.`);
        if (v.kind === "num") return { t: v.t, v: v.v };
        if (v.kind === "arr") throw new SketchError(e.line, `${e.name} is an array. Use one item, like ${e.name}[0].`);
        throw new SketchError(e.line, `${e.name} is a servo, not a number.`);
      }
      case "index": {
        if (e.arr.k !== "id") throw new SketchError(e.line, `Only arrays can be indexed.`);
        const v = this.findVar(e.arr.name);
        if (!v || v.kind !== "arr") throw new SketchError(e.line, `${e.arr.name} isn't an array.`);
        const i = this.index(v, (yield* this.evalNum(e.idx)).v, e.line);
        return { t: v.t, v: v.a[i] };
      }
      case "unary": {
        const a = yield* this.evalNum(e.e);
        if (e.op === "!") return { t: "bool", v: a.v ? 0 : 1 };
        const t = promote(a.t);
        if (e.op === "-") return num(t, -a.v);
        if (e.op === "+") return num(t, a.v);
        if (t === "float") throw new SketchError(e.line, `~ only works on whole numbers.`);
        return num(t, Number(BigInt.asIntN(32, ~BigInt(a.v))));
      }
      case "incdec": {
        const tg = yield* this.target(e.target);
        const old = tg.get();
        const nv = tg.set(old.v + (e.op === "++" ? 1 : -1));
        return e.prefix ? nv : old;
      }
      case "bin": {
        if (e.op === "&&") {
          if (!(yield* this.evalNum(e.l)).v) return { t: "bool", v: 0 };
          return { t: "bool", v: (yield* this.evalNum(e.r)).v ? 1 : 0 };
        }
        if (e.op === "||") {
          if ((yield* this.evalNum(e.l)).v) return { t: "bool", v: 1 };
          return { t: "bool", v: (yield* this.evalNum(e.r)).v ? 1 : 0 };
        }
        const a = yield* this.evalNum(e.l);
        const b = yield* this.evalNum(e.r);
        return this.arith(e.op, a, b, e.line);
      }
      case "assign": {
        const tg = yield* this.target(e.target);
        const val = yield* this.evalNum(e.value);
        if (e.op === "=") return tg.set(val.v);
        const cur = tg.get();
        const r = this.arith(e.op.slice(0, -1), cur, val, e.line);
        return tg.set(r.v);
      }
      case "cond":
        return (yield* this.evalNum(e.c)).v ? yield* this.eval(e.a) : yield* this.eval(e.b);
      case "cast": {
        const a = yield* this.evalNum(e.e);
        return num(e.t, a.v);
      }
      case "call":
        return yield* this.call(e);
    }
  }

  private *call(e: Expr & { k: "call" }): Generator<void, Val, void> {
    const args: Val[] = [];
    for (const a of e.args) args.push(yield* this.eval(a));
    const n = (i: number): Num => {
      const a = args[i];
      if (!a || a.t === "str") throw new SketchError(e.line, `${e.name}() needs a number here, not text.`);
      return a;
    };
    const VOID: Num = { t: "int", v: 0 };

    if (e.obj === "Serial") {
      switch (e.name) {
        case "begin":
          this.baud = Math.max(300, Math.trunc(n(0).v));
          this.t += 20;
          return VOID;
        case "print":
        case "println": {
          let text = args.length ? this.format(args[0], args[1] ? n(1) : null, e.line) : "";
          if (e.name === "println") text += "\r\n";
          this.serialOut(text);
          return { t: "uint", v: text.length };
        }
        case "available":
          return { t: "int", v: 0 };
        case "flush":
          this.t = Math.max(this.t, this.txFreeAt);
          return VOID;
        case "end":
          this.baud = 0;
          return VOID;
      }
    }
    if (e.obj) {
      const v = this.findVar(e.obj);
      if (!v || v.kind !== "servo") throw new SketchError(e.line, `${e.obj} isn't a servo.`);
      const s = v.s;
      const refresh = () => s.pin && this.updatePin(s.pin);
      switch (e.name) {
        case "attach": {
          const pin = this.pinName(n(0).v, e.line, `${e.obj}.attach`);
          if (this.servos.some((o) => o !== s && o.pin === pin)) throw new SketchError(e.line, `Another servo is already attached to ${pin}.`);
          if (s.pin && s.pin !== pin) {
            const old = s.pin;
            s.pin = null;
            this.updatePin(old);
          }
          s.min = args[1] ? Math.trunc(n(1).v) : MIN_PULSE;
          s.max = args[2] ? Math.trunc(n(2).v) : MAX_PULSE;
          s.pin = pin;
          if (!this.servos.includes(s)) this.servos.push(s);
          this.dir[pin] = true;
          delete this.pwm[pin];
          if (this.pwm.D9 !== undefined || this.pwm.D10 !== undefined)
            throw new SketchError(e.line, `The Servo library takes over the timer behind pins 9 and 10, so analogWrite on those pins stops working once a servo is attached. Use pin 3, 5, 6 or 11 for analogWrite.`);
          refresh();
          this.t += 10;
          return { t: "byte", v: this.servos.indexOf(s) };
        }
        case "write": {
          let value = Math.trunc(n(0).v);
          if (value < MIN_PULSE) {
            value = Math.min(180, Math.max(0, value));
            value = longMap(value, 0, 180, s.min, s.max, e.line);
          }
          s.us = Math.min(s.max, Math.max(s.min, value));
          refresh();
          this.t += 4;
          return VOID;
        }
        case "writeMicroseconds":
          s.us = Math.min(s.max, Math.max(s.min, Math.trunc(n(0).v)));
          refresh();
          this.t += 4;
          return VOID;
        case "read":
          return { t: "int", v: longMap(s.us + 1, s.min, s.max, 0, 180, e.line) };
        case "readMicroseconds":
          return { t: "int", v: s.pin ? s.us : 0 };
        case "attached":
          return { t: "bool", v: s.pin ? 1 : 0 };
        case "detach": {
          if (s.pin) {
            const pin = s.pin;
            s.pin = null;
            this.servos = this.servos.filter((x) => x !== s);
            this.port[pin] = false;
            this.updatePin(pin);
          }
          return VOID;
        }
      }
    }

    const f = this.prog.funcs.get(e.name);
    if (f) {
      const r = yield* this.callUser(f, args);
      return r ?? VOID;
    }

    switch (e.name) {
      case "pinMode": {
        const pin = this.pinName(n(0).v, e.line, "pinMode");
        const mode = Math.trunc(n(1).v);
        if (mode === 1) this.dir[pin] = true;
        else if (mode === 0 || mode === 2) {
          this.dir[pin] = false;
          delete this.pwm[pin];
          this.port[pin] = mode === 2;
        } else throw new SketchError(e.line, `pinMode() takes INPUT, OUTPUT or INPUT_PULLUP.`);
        this.updatePin(pin);
        this.t += DIGITAL_US;
        return VOID;
      }
      case "digitalWrite": {
        const pin = this.pinName(n(0).v, e.line, "digitalWrite");
        const high = n(1).v !== 0;
        delete this.pwm[pin];
        this.setPort(pin, high);
        if (!this.dir[pin] && high)
          this.note(
            `in:${pin}`,
            `Line ${e.line}: ${pin} is still an INPUT, so digitalWrite(HIGH) only switches on its weak built-in pull-up (an LED would glow very faintly). Add pinMode(${pin.replace(/^D/, "")}, OUTPUT); to setup().`,
          );
        this.updatePin(pin);
        this.t += DIGITAL_US;
        return VOID;
      }
      case "digitalRead": {
        const pin = this.pinName(n(0).v, e.line, "digitalRead");
        this.t += DIGITAL_US;
        const r = this.io.read(pin, this.pins);
        if (r.digital === "HIGH") return { t: "int", v: 1 };
        if (r.digital === "LOW") return { t: "int", v: 0 };
        this.note(
          `float:${pin}`,
          r.digital === "floating"
            ? `${pin} is floating: nothing connects it to 5V or GND, so digitalRead gives random answers. Add a pull-down resistor or use INPUT_PULLUP.`
            : `${pin} is between LOW and HIGH, so digitalRead can give either answer.`,
        );
        return { t: "int", v: this.rand() < 0.5 ? 0 : 1 };
      }
      case "analogRead": {
        let ch = Math.trunc(n(0).v);
        if (ch >= 14 && ch <= 19) ch -= 14;
        if (ch < 0 || ch > 5) throw new SketchError(e.line, `analogRead() only works on A0 to A5.`);
        const pin = `A${ch}`;
        this.t += ANALOG_READ_US;
        const r = this.io.read(pin, this.pins);
        if (r.digital === "floating") {
          this.note(`afloat:${pin}`, `${pin} isn't connected to anything, so analogRead gives random values.`);
          return { t: "int", v: Math.floor(200 + this.rand() * 400) };
        }
        return { t: "int", v: r.analog ?? 0 };
      }
      case "analogWrite": {
        const pin = this.pinName(n(0).v, e.line, "analogWrite");
        let val = Math.trunc(n(1).v);
        if (val < 0 || val > 255) {
          this.note(`aw:${e.line}`, `Line ${e.line}: analogWrite takes 0 to 255. ${val} doesn't fit in the 8-bit timer, so it wraps around to ${val & 255}.`);
          val &= 255;
        }
        if (this.servos.some((s) => s.pin) && (pin === "D9" || pin === "D10"))
          throw new SketchError(e.line, `The Servo library takes over the timer behind pins 9 and 10, so analogWrite on ${pin} doesn't work while a servo is attached. Use pin 3, 5, 6 or 11 for analogWrite.`);
        this.dir[pin] = true;
        if (val === 0 || val === 255 || !PWM_PINS.has(pin)) {
          if (!PWM_PINS.has(pin) && val !== 0 && val !== 255)
            this.note(`pwm:${pin}`, `${pin} can't do PWM (only 3, 5, 6, 9, 10 and 11 have the ~ mark), so analogWrite just turns it ${val < 128 ? "off" : "fully on"}.`);
          delete this.pwm[pin];
          this.setPort(pin, val >= 128);
        } else this.pwm[pin] = val;
        this.updatePin(pin);
        this.t += 8;
        return VOID;
      }
      case "delay": {
        const ms = n(0).v;
        if (ms < 0) throw new SketchError(e.line, `delay() needs a positive number of milliseconds.`);
        this.t += wrap("ulong", ms) * 1000;
        if (this.t > this.deadline) yield;
        return VOID;
      }
      case "delayMicroseconds": {
        const us = n(0).v;
        if (us < 0) throw new SketchError(e.line, `delayMicroseconds() needs a positive number.`);
        this.t += wrap("uint", us);
        return VOID;
      }
      case "millis":
        return { t: "ulong", v: wrap("ulong", Math.floor(this.t / 1000)) };
      case "micros":
        return { t: "ulong", v: wrap("ulong", Math.floor(this.t / 4) * 4) };
      case "pulseIn":
      case "pulseInLong": {
        const pin = this.pinName(n(0).v, e.line, e.name);
        const state = n(1).v !== 0;
        const timeout = args[2] ? n(2).v : 1_000_000;
        const echo = state ? this.io.echo(pin, this.pins) : null;
        const fell = echo ? this.trigFall[echo.trig] : undefined;
        // the sensor starts its echo pulse shortly after a 10 µs trigger pulse ends
        const start = fell !== undefined ? fell + ECHO_DELAY_US : -1;
        if (echo && fell !== undefined && this.t <= start && start - this.t < timeout) {
          delete this.trigFall[echo.trig];
          this.t = start + echo.micros;
          return { t: "ulong", v: echo.micros };
        }
        if (!echo) this.note(`pulse:${pin}`, `pulseIn on ${pin} found no pulse, so it waited for the timeout and returned 0.`);
        else this.note(`trig:${echo.trig}`, `The sensor only answers after a 10 µs HIGH pulse on its Trig pin (${echo.trig}), sent just before pulseIn.`);
        this.t += timeout;
        if (this.t > this.deadline) yield;
        return { t: "ulong", v: 0 };
      }
      case "map":
        return { t: "long", v: longMap(n(0).v, n(1).v, n(2).v, n(3).v, n(4).v, e.line) };
      case "constrain": {
        const [x, lo, hi] = [n(0), n(1), n(2)];
        const t = common(common(x.t, lo.t), hi.t);
        return num(t, x.v < lo.v ? lo.v : x.v > hi.v ? hi.v : x.v);
      }
      case "min":
      case "max": {
        const [a, b] = [n(0), n(1)];
        const t = common(a.t, b.t);
        return num(t, e.name === "min" ? Math.min(a.v, b.v) : Math.max(a.v, b.v));
      }
      case "abs":
        return num(promote(n(0).t), Math.abs(n(0).v));
      case "sq":
        return this.arith("*", n(0), n(0), e.line);
      case "sqrt":
        return num("float", Math.sqrt(n(0).v));
      case "pow":
        return num("float", Math.pow(n(0).v, n(1).v));
      case "sin":
        return num("float", Math.sin(n(0).v));
      case "cos":
        return num("float", Math.cos(n(0).v));
      case "tan":
        return num("float", Math.tan(n(0).v));
      case "fabs":
        return num("float", Math.abs(n(0).v));
      case "floor":
        return num("float", Math.floor(n(0).v));
      case "ceil":
        return num("float", Math.ceil(n(0).v));
      case "round": {
        const x = n(0).v;
        return num("long", x >= 0 ? Math.trunc(x + 0.5) : Math.trunc(x - 0.5));
      }
      case "random": {
        const lo = args.length === 2 ? n(0).v : 0;
        const hi = args.length === 2 ? n(1).v : n(0).v;
        if (hi <= lo) return { t: "long", v: lo };
        return { t: "long", v: lo + Math.floor(this.rand() * (hi - lo)) };
      }
      case "randomSeed":
        this.seed = (Math.trunc(n(0).v) >>> 0) || 1;
        return VOID;
    }
    throw new SketchError(e.line, `${e.name}() isn't supported here. This lab understands: ${SUPPORTED}.`);
  }

  private rand() {
    // xorshift32: repeatable, like random() on a real board without randomSeed
    let x = this.seed;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.seed = x >>> 0 || 1;
    return this.seed / 4294967296;
  }
}

/** Time from the end of the trigger pulse to the start of the echo pulse (the 8-cycle 40 kHz burst, ≈ 200 µs, plus processing). */
export const ECHO_DELAY_US = 250;

/** Parse and check a sketch without running it. Returns null when it's fine. */
export function compile(source: string): SketchError | null {
  try {
    check(parse(source));
    return null;
  } catch (e) {
    if (e instanceof SketchError) return e;
    throw e;
  }
}
