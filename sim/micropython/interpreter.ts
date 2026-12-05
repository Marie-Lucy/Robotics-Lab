/**
 * Runs a MicroPython program against the simulated Raspberry Pi Pico.
 *
 * Like the Arduino interpreter, time is virtual and counted in microseconds:
 * every statement costs about STMT_US (MicroPython on a 125 MHz RP2040 runs
 * roughly 100 000 simple statements a second), time.sleep() moves the clock
 * on, and the runner resumes the program each animation frame up to the real
 * time that has passed.
 *
 * The program runs once from top to bottom, as main.py does on a real Pico.
 * When it ends, the pins keep their last settings.
 *
 * Behaviour follows MicroPython's rp2 port: machine.Pin, machine.PWM and
 * machine.ADC (ports/rp2/machine_pin.c, machine_pwm.c, machine_adc.c), the
 * time module, single-precision floats and arbitrary-size ints (limited here
 * to ±2^53, with a clear error past that).
 */
import { SketchError, closest } from "../arduino/errors";
import type { SketchIO } from "../arduino/interpreter";
import { PICO_GPIO, picoAdc } from "../pico";
import { servoAngle, type PinCtl } from "../uno";
import { EXC_PARENT, PyError, excMatches, PY_SUPPORTED } from "./errors";
import { Unhashable, dictCopy, dictDelete, dictEntries, dictGet, dictSet, findSlot, hashOf, newDict, type Dict } from "./dict";
import { parse, type Expr, type Param, type Stmt } from "./parser";
import {
  FALSE,
  NONE,
  TRUE,
  bool,
  float,
  formatSpec,
  int,
  rangeLen,
  repr,
  str,
  toStr,
  truthy,
  typeName,
  viewItems,
  type Native,
  type Val,
} from "./values";

export type { Val } from "./values";

/** Virtual time per statement or loop pass, µs (see VERIFY.md: a modelling estimate). */
const STMT_US = 10;
const MAX_DEPTH = 40;
/** machine.freq() on an RP2040 with MicroPython's default clock. */
const CPU_HZ = 125_000_000;
/** time.ticks_*() wrap at 2^30 (MICROPY_PY_TIME_TICKS_PERIOD on 32-bit ports). */
const TICKS_PERIOD = 2 ** 30;
const BIG = 2 ** 53;

/** How often a pin with an irq() is checked for edges, µs of virtual time. */
const IRQ_POLL_US = 1000;
const IRQ_FALLING = 4;
const IRQ_RISING = 8;

type Sig = undefined | "break" | "continue" | { ret: Val };
type TimerState = { obj: Val; cb: Val; period: number; periodic: boolean; next: number; on: boolean };
type IrqState = { pin: Val; handler: Val; trigger: number; last: 0 | 1 | null; flags: number };

class Scope {
  vars = new Map<string, Val>();
  constructor(
    public fn: { locals: Set<string>; globals: Set<string> } | null,
    public parent: Scope | null,
  ) {}
}

type PinState = { mode: "in" | "out" | "od" | "pwm" | "adc" | null; pull: "up" | "down" | null; latch: boolean };
type PwmChan = { kind: "u16" | "ns" | null; duty: number; invert: boolean };

export type PyStatus = "running" | "error" | "done";

export class PyProgram {
  t = 0;
  ops = 0;
  deadline = 0;
  budget = 0;
  pins: Record<string, PinCtl> = {};
  pinVersion = 0;
  serial: string[] = [];
  serialPartial = "";
  serialVersion = 0;
  notes: string[] = [];
  error: SketchError | null = null;
  line = 0;
  /** The program reached its end (the pins keep their settings). */
  done = false;

  private prog: Stmt[];
  private io: SketchIO;
  private gen: Generator<void, void, void>;
  private globals = new Scope(null, null);
  private builtins = new Map<string, Val>();
  private modules = new Map<string, Val>();
  private depth = 0;
  private handling: PyError[] = [];
  private seed = 1;
  private noted = new Set<string>();
  private pinState = new Map<number, PinState>();
  private pwmChan = new Map<number, PwmChan>(); // key: slice * 2 + channel
  private sliceFreq = new Map<number, number>();
  private pinsJson = "{}";
  /** Running machine.Timer objects. */
  private timers = new Set<TimerState>();
  /** Pin.irq() settings by GPIO. */
  private irqs = new Map<number, IrqState>();
  /** When the pins with an irq() are next checked for edges. */
  private pollAt = Infinity;
  /** The next time a timer is due or the irq pins need checking. */
  private evAt = Infinity;
  /** A callback is running: like MicroPython's scheduler, no other callback starts until it returns. */
  private inCallback = false;

  constructor(source: string, io: SketchIO) {
    try {
      this.prog = parse(source);
    } catch (e) {
      if (e instanceof PyError) throw e.toSketchError();
      throw e;
    }
    this.io = io;
    this.setupBuiltins();
    this.gen = this.main();
  }

  step(untilMicros: number, maxOps = 12000): PyStatus {
    if (this.error) return "error";
    if (this.done) return "done";
    if (this.t > untilMicros) return "running";
    this.deadline = untilMicros;
    this.budget = this.ops + maxOps;
    try {
      const r = this.gen.next();
      if (r.done) {
        this.done = true;
        return "done";
      }
    } catch (e) {
      if (e instanceof PyError) this.error = e.toSketchError();
      else if (e instanceof SketchError) this.error = e;
      else if (e instanceof RangeError) this.error = new SketchError(this.line, "RuntimeError: maximum recursion depth exceeded. Does a function call itself forever?");
      else this.error = new SketchError(this.line, `Something went wrong running the program: ${(e as Error).message}`);
      return "error";
    }
    return "running";
  }

  private *main(): Generator<void, void, void> {
    const sig = yield* this.block(this.prog, this.globals);
    if (sig === "break" || sig === "continue") throw new PyError("SyntaxError", this.line, `${sig} only works inside a loop.`);
    // Like the REPL after main.py ends: timers and pin interrupts keep running.
    if (this.evAt < Infinity)
      this.note("idle", "The program reached its end, but its timers and pin interrupts keep running, as on a real Pico. Press Stop to end them.");
    while (this.evAt < Infinity) {
      if (this.evAt > this.t) this.t = this.evAt;
      this.ops++;
      if (this.t > this.deadline || this.ops > this.budget) yield;
      yield* this.service();
    }
  }

  // ---------------------------------------------------------------- callbacks
  private refreshEv() {
    let at = this.irqs.size && [...this.irqs.values()].some((q) => q.handler.t !== "none" && q.trigger) ? this.pollAt : Infinity;
    for (const tm of this.timers) if (tm.on && tm.next < at) at = tm.next;
    this.evAt = at;
  }

  /** Wait until virtual time `end`, running timer and interrupt callbacks that come due on the way. */
  private *wait(end: number): Generator<void, void, void> {
    for (;;) {
      const ev = this.inCallback ? Infinity : this.evAt;
      if (ev >= end) {
        this.t = end;
        if (this.t > this.deadline) yield;
        return;
      }
      if (ev > this.t) this.t = ev;
      this.ops++;
      if (this.t > this.deadline || this.ops > this.budget) yield;
      yield* this.service();
    }
  }

  private level(g: number): 0 | 1 | null {
    const name = `GP${g}`;
    if (!PICO_GPIO.includes(name)) return g === 24 ? 1 : this.state(g).latch ? 1 : 0;
    const r = this.io.read(name, this.pins);
    return r.digital === "HIGH" ? 1 : r.digital === "LOW" ? 0 : null;
  }

  /** Run the callbacks that are due, one after the other (MicroPython's soft scheduler). */
  private *service(): Generator<void, void, void> {
    if (this.inCallback || this.t < this.evAt) return;
    const due: { fn: Val; arg: Val }[] = [];
    if (this.t >= this.pollAt) {
      this.pollAt = this.t + IRQ_POLL_US;
      for (const q of this.irqs.values()) {
        if (q.handler.t === "none" || !q.trigger) continue;
        const now = this.level(q.pin.t === "obj" ? (q.pin.data.gpio as number) : 0);
        // a floating pin keeps its last level here (on a real Pico it can fire at random)
        if (now === null || now === q.last) continue;
        const edge = q.last === null ? 0 : now ? IRQ_RISING : IRQ_FALLING;
        q.last = now;
        if (edge & q.trigger) {
          q.flags = edge;
          due.push({ fn: q.handler, arg: q.pin });
        }
      }
    }
    for (const tm of [...this.timers].sort((a, b) => a.next - b.next)) {
      if (!tm.on || tm.next > this.t) continue;
      if (tm.periodic) {
        tm.next += tm.period;
        // a callback slower than its period: skip the missed calls rather than pile them up
        if (tm.next <= this.t) tm.next = this.t + tm.period;
      } else {
        tm.on = false;
        this.timers.delete(tm);
      }
      due.push({ fn: tm.cb, arg: tm.obj });
    }
    this.refreshEv();
    for (const d of due) yield* this.runCallback(d.fn, d.arg);
  }

  private *runCallback(fn: Val, arg: Val): Generator<void, void, void> {
    if (fn.t === "none") return;
    const line = this.line;
    this.inCallback = true;
    try {
      yield* this.call(fn, [arg], new Map(), line);
    } catch (e) {
      if (!(e instanceof PyError)) throw e;
      // an error in a callback is printed, and the main program carries on
      const where = fn.t === "func" ? fn.name : "callback";
      this.output(`Traceback (most recent call last):\n  File "main.py", line ${e.line}, in ${where}\n${e.type}: ${e.message}\n`);
      this.note(
        `cberr:${e.line}`,
        `The callback ${where}() stopped with ${e.type} on line ${e.line}. On a Pico an error in a callback is printed in the shell and the rest of the program keeps going.`,
      );
    } finally {
      this.inCallback = false;
      this.line = line;
      this.refreshEv();
    }
  }

  // ---------------------------------------------------------------- helpers
  private note(key: string, text: string) {
    if (this.noted.has(key)) return;
    this.noted.add(key);
    this.notes.push(text);
  }
  private rand() {
    this.seed = (this.seed * 1103515245 + 12345) % 2147483648;
    return this.seed / 2147483648;
  }
  private *tick() {
    this.ops++;
    this.t += STMT_US;
    if (this.t > this.deadline || this.ops > this.budget) yield;
  }
  private err(type: string, line: number, msg: string) {
    return new PyError(type, line, msg);
  }
  private checkInt(v: number, line: number): Val {
    if (!Number.isFinite(v) || Math.abs(v) > BIG)
      throw this.err("OverflowError", line, "this whole number has grown too big for the simulator (more than 2**53). A real Pico can hold bigger ones, but here keep numbers smaller.");
    return int(v);
  }
  private num(v: Val, line: number, what: string): number {
    if (v.t === "int" || v.t === "float") return v.v;
    if (v.t === "bool") return v.v ? 1 : 0;
    throw this.err("TypeError", line, `${what} needs a number, but got ${describe(v)}.`);
  }
  private intArg(v: Val, line: number, what: string): number {
    if (v.t === "int") return v.v;
    if (v.t === "bool") return v.v ? 1 : 0;
    if (v.t === "float") throw this.err("TypeError", line, `${what} needs a whole number, but got the float ${repr(v)}. Use int(…) or round(…) to turn it into one.`);
    throw this.err("TypeError", line, `${what} needs a whole number, but got ${describe(v)}.`);
  }
  private argc(name: string, a: Val[], min: number, max: number, line: number) {
    if (a.length < min || a.length > max) {
      const want = min === max ? `${min}` : max === Infinity ? `at least ${min}` : `${min} to ${max}`;
      throw this.err("TypeError", line, `${name}() takes ${want} argument${want === "1" ? "" : "s"}, but got ${a.length}.`);
    }
  }
  private noKw(name: string, kw: Map<string, Val>, line: number, allowed: string[] = []) {
    for (const k of kw.keys())
      if (!allowed.includes(k)) throw this.err("TypeError", line, `${name}() doesn't take ${k}=.${allowed.length ? ` It understands ${allowed.map((x) => x + "=").join(", ")}.` : ""}`);
  }
  private builtin(name: string, fn: Native): Val {
    return { t: "builtin", name, fn };
  }

  // ---------------------------------------------------------------- names
  private lookup(name: string, scope: Scope, line: number): Val {
    for (let s: Scope | null = scope; s; s = s.parent) {
      if (s.fn) {
        if (s.fn.globals.has(name)) break;
        if (s.fn.locals.has(name)) {
          const v = s.vars.get(name);
          if (v) return v;
          throw this.err(
            "NameError",
            line,
            `local variable '${name}' referenced before assignment. The function sets ${name} somewhere, which makes it local. To change the ${name} outside the function, add global ${name} at its top.`,
          );
        }
        continue;
      }
      const v = s.vars.get(name);
      if (v) return v;
    }
    const g = this.globals.vars.get(name);
    if (g) return g;
    const b = this.builtins.get(name);
    if (b) return b;
    throw this.err("NameError", line, `name '${name}' isn't defined.${this.nameHint(name, scope)}`);
  }
  private nameHint(name: string, scope: Scope): string {
    const lower: Record<string, string> = { true: "True", false: "False", none: "None", null: "None" };
    if (lower[name]) return ` Python writes it with a capital letter: ${lower[name]}.`;
    if (["Pin", "PWM", "ADC", "Timer"].includes(name)) return ` Add from machine import ${name} at the top of the program.`;
    if (name === "machine" || name === "time" || name === "utime" || name === "math" || name === "random") return ` Add import ${name} at the top of the program.`;
    if (["sleep", "sleep_ms", "sleep_us", "ticks_ms", "ticks_diff"].includes(name)) return ` Write time.${name}(…) after import time, or add from time import ${name}.`;
    if (name === "delay" || name === "millis") return ` That's Arduino. In MicroPython use time.sleep_ms(…) or time.ticks_ms().`;
    const known = new Set<string>([...this.builtins.keys(), ...this.globals.vars.keys()]);
    for (let s: Scope | null = scope; s; s = s.parent) for (const k of s.vars.keys()) known.add(k);
    const near = closest(name, known);
    return near && near !== name ? ` Did you mean ${near}?` : "";
  }
  private assignName(name: string, v: Val, scope: Scope) {
    if (scope.fn && !scope.fn.globals.has(name)) scope.vars.set(name, v);
    else this.globals.vars.set(name, v);
  }

  // ---------------------------------------------------------------- statements
  private *block(body: Stmt[], scope: Scope): Generator<void, Sig, void> {
    for (const s of body) {
      const sig = yield* this.exec(s, scope);
      if (sig) return sig;
    }
    return undefined;
  }

  private *exec(s: Stmt, scope: Scope): Generator<void, Sig, void> {
    this.line = s.line;
    this.ops++;
    this.t += STMT_US;
    if (this.t > this.deadline || this.ops > this.budget) yield;
    if (this.t >= this.evAt && !this.inCallback) yield* this.service();
    switch (s.k) {
      case "expr": {
        const e = s.e;
        // a bare name or attribute that is a function: probably meant to call it
        const v = yield* this.eval(e, scope);
        if ((v.t === "method" || v.t === "builtin" || v.t === "func") && (e.k === "attr" || e.k === "name"))
          this.note(`nocall:${s.line}`, `Line ${s.line} names ${v.name} but doesn't call it, so nothing happens. Add brackets: ${exprText(e)}().`);
        return undefined;
      }
      case "assign": {
        const v = yield* this.eval(s.value, scope);
        for (const t of s.targets) yield* this.store(t, v, scope);
        return undefined;
      }
      case "aug": {
        const cur = yield* this.eval(s.target, scope);
        const rhs = yield* this.eval(s.value, scope);
        let out: Val;
        if (cur.t === "list" && s.op === "+") {
          // list += iterable changes the list in place
          for (const x of this.iterate(rhs, s.line)) cur.items.push(x);
          out = cur;
        } else if (cur.t === "dict" && s.op === "|" && rhs.t === "dict") {
          for (const e of dictEntries(rhs)) dictSet(cur, e.k, e.v);
          out = cur;
        } else out = this.binop(s.op, cur, rhs, s.line);
        yield* this.store(s.target, out, scope);
        return undefined;
      }
      case "if": {
        for (const b of s.branches) {
          this.line = b.c.line;
          if (truthy(yield* this.eval(b.c, scope))) return yield* this.block(b.body, scope);
        }
        if (s.else) return yield* this.block(s.else, scope);
        return undefined;
      }
      case "while": {
        let broke = false;
        while (truthy(yield* this.eval(s.c, scope))) {
          const sig = yield* this.block(s.body, scope);
          if (sig === "break") {
            broke = true;
            break;
          }
          if (sig && sig !== "continue") return sig;
          this.line = s.line;
          yield* this.tick();
        }
        if (!broke && s.else) return yield* this.block(s.else, scope);
        return undefined;
      }
      case "for": {
        const it = yield* this.eval(s.iter, scope);
        let broke = false;
        for (const x of this.iterate(it, s.line)) {
          yield* this.store(s.target, x, scope);
          const sig = yield* this.block(s.body, scope);
          if (sig === "break") {
            broke = true;
            break;
          }
          if (sig && sig !== "continue") return sig;
          this.line = s.line;
          yield* this.tick();
        }
        if (!broke && s.else) return yield* this.block(s.else, scope);
        return undefined;
      }
      case "break":
        return "break";
      case "continue":
        return "continue";
      case "pass":
        return undefined;
      case "return":
        if (!scope.fn) throw this.err("SyntaxError", s.line, "return only works inside a function (def).");
        return { ret: s.e ? yield* this.eval(s.e, scope) : NONE };
      case "def": {
        const defaults: (Val | null)[] = [];
        for (const p of s.params) defaults.push(p.def ? yield* this.eval(p.def, scope) : null);
        this.assignName(
          s.name,
          { t: "func", name: s.name, params: s.params, defaults, body: s.body, locals: s.locals, globals: s.globals, closure: scope },
          scope,
        );
        return undefined;
      }
      case "global":
        return undefined;
      case "import":
        for (const m of s.mods) {
          const mod = this.importModule(m.mod, s.line);
          this.assignName(m.as ?? m.mod.split(".")[0], mod, scope);
        }
        return undefined;
      case "from": {
        const mod = this.importModule(s.mod, s.line);
        if (mod.t !== "module") return undefined;
        if (s.names === "*") {
          for (const [k, v] of mod.attrs) if (!k.startsWith("_")) this.assignName(k, v, scope);
          return undefined;
        }
        for (const n of s.names) {
          const v = mod.attrs.get(n.name);
          if (!v) {
            const near = closest(n.name, mod.attrs.keys());
            throw this.err("ImportError", s.line, `can't import name ${n.name} from ${s.mod}.${near ? ` Did you mean ${near}? Names are case-sensitive.` : ""}`);
          }
          this.assignName(n.as ?? n.name, v, scope);
        }
        return undefined;
      }
      case "try":
        return yield* this.tryStmt(s, scope);
      case "raise": {
        if (!s.e) {
          const cur = this.handling[this.handling.length - 1];
          if (!cur) throw this.err("RuntimeError", s.line, "raise on its own only works inside an except block.");
          throw cur;
        }
        const v = yield* this.eval(s.e, scope);
        if (v.t === "class" && v.exc) throw this.err(v.name, s.line, "");
        if (v.t === "exc") throw this.err(v.type, s.line, v.msg);
        throw this.err("TypeError", s.line, "raise needs an exception, like raise ValueError(\"what went wrong\").");
      }
      case "assert": {
        if (!truthy(yield* this.eval(s.c, scope))) {
          const msg = s.msg ? toStr(yield* this.eval(s.msg, scope)) : "";
          throw this.err("AssertionError", s.line, msg);
        }
        return undefined;
      }
      case "del":
        for (const t of s.targets) {
          if (t.k === "name") {
            const holder = scope.fn && !scope.fn.globals.has(t.name) ? scope : this.globals;
            if (!holder.vars.delete(t.name)) throw this.err("NameError", s.line, `name '${t.name}' isn't defined.`);
          } else if (t.k === "index") {
            const obj = yield* this.eval(t.obj, scope);
            const i = yield* this.eval(t.idx, scope);
            if (obj.t === "dict") {
              if (dictDelete(obj, this.key(i, s.line)) === undefined) throw this.keyError(i, s.line);
              continue;
            }
            if (obj.t !== "list") throw this.err("TypeError", s.line, `can't delete items from ${describe(obj)}.`);
            obj.items.splice(this.index(obj.items.length, i, s.line, "list"), 1);
          } else throw this.err("SyntaxError", s.line, "del works on names, list items and dictionary keys.");
        }
        return undefined;
    }
  }

  private *tryStmt(s: Stmt & { k: "try" }, scope: Scope): Generator<void, Sig, void> {
    let sig: Sig;
    let pending: unknown = null;
    try {
      let caught = false;
      try {
        sig = yield* this.block(s.body, scope);
      } catch (e) {
        if (!(e instanceof PyError)) throw e;
        caught = true;
        let handler: (typeof s.handlers)[number] | null = null;
        for (const h of s.handlers) {
          if (!h.types) {
            handler = h;
            break;
          }
          const tv = yield* this.eval(h.types, scope);
          const list = tv.t === "tuple" ? tv.items : [tv];
          if (list.some((c) => c.t === "class" && c.exc && excMatches(e.type, c.name))) {
            handler = h;
            break;
          }
          for (const c of list) if (!(c.t === "class" && c.exc)) throw this.err("TypeError", h.line, "except needs an exception class, like except ValueError:");
        }
        if (!handler) throw e;
        if (handler.as) this.assignName(handler.as, { t: "exc", type: e.type, msg: e.message }, scope);
        this.handling.push(e);
        try {
          sig = yield* this.block(handler.body, scope);
        } finally {
          this.handling.pop();
        }
      }
      if (!caught && s.else) sig = yield* this.block(s.else, scope);
    } catch (e) {
      pending = e;
    }
    if (s.finally) {
      const f = yield* this.block(s.finally, scope);
      if (f) return f;
    }
    if (pending) throw pending;
    return sig;
  }

  private *store(t: Expr, v: Val, scope: Scope): Generator<void, void, void> {
    switch (t.k) {
      case "name":
        if (this.builtins.has(t.name) && ["print", "range", "len", "int", "str", "list"].includes(t.name))
          this.note(`shadow:${t.name}`, `${t.name} is a built-in Python function. Using it as a variable name hides the built-in, so ${t.name}(…) stops working.`);
        this.assignName(t.name, v, scope);
        return;
      case "tuple":
      case "list": {
        const items = [...this.iterate(v, t.line)];
        if (items.length !== t.items.length)
          throw this.err(
            "ValueError",
            t.line,
            items.length > t.items.length
              ? `too many values to unpack (expected ${t.items.length}, got ${items.length}).`
              : `not enough values to unpack (expected ${t.items.length}, got ${items.length}).`,
          );
        for (let i = 0; i < items.length; i++) yield* this.store(t.items[i], items[i], scope);
        return;
      }
      case "index": {
        const obj = yield* this.eval(t.obj, scope);
        const i = yield* this.eval(t.idx, scope);
        if (obj.t === "list") {
          obj.items[this.index(obj.items.length, i, t.line, "list")] = v;
          return;
        }
        if (obj.t === "dict") {
          dictSet(obj, this.key(i, t.line), v);
          return;
        }
        if (obj.t === "str") throw this.err("TypeError", t.line, "text can't be changed letter by letter. Build a new text instead, like s = s[:2] + 'x'.");
        if (obj.t === "tuple") throw this.err("TypeError", t.line, "a tuple can't be changed after it's made. Use a list [ ] if the items need to change.");
        throw this.err("TypeError", t.line, `${describe(obj)} can't be changed with [ ].`);
      }
      case "attr": {
        const obj = yield* this.eval(t.obj, scope);
        const cur = this.getAttr(obj, t.name, t.line, true);
        if (cur && (cur.t === "method" || cur.t === "builtin"))
          throw this.err(
            "AttributeError",
            t.line,
            `${t.name} is a method, so it can't be given a value with =. Call it instead: ${exprText(t)}(${repr(v)}).`,
          );
        throw this.err("AttributeError", t.line, `can't set ${t.name} on ${describe(obj)}.`);
      }
      default:
        throw this.err("SyntaxError", t.line, "can't assign to this.");
    }
  }

  // ---------------------------------------------------------------- expressions
  private *eval(e: Expr, scope: Scope): Generator<void, Val, void> {
    switch (e.k) {
      case "num":
        return e.t === "int" ? this.checkInt(e.v, e.line) : float(e.v);
      case "str":
        return str(e.s);
      case "fstr": {
        let out = "";
        for (const p of e.parts) {
          if (typeof p === "string") out += p;
          else {
            const v = yield* this.eval(p.e, scope);
            out += formatSpec(v, p.spec, (m) => this.err("ValueError", e.line, m));
          }
        }
        return str(out);
      }
      case "const":
        return e.v === null ? NONE : bool(e.v);
      case "name":
        return this.lookup(e.name, scope, e.line);
      case "bool": {
        const l = yield* this.eval(e.l, scope);
        if (e.op === "and" ? !truthy(l) : truthy(l)) return l;
        return yield* this.eval(e.r, scope);
      }
      case "unary": {
        const v = yield* this.eval(e.e, scope);
        if (e.op === "not") return bool(!truthy(v));
        if (v.t !== "int" && v.t !== "float" && v.t !== "bool") throw this.err("TypeError", e.line, `${e.op} doesn't work on ${describe(v)}.`);
        const x = v.t === "bool" ? (v.v ? 1 : 0) : v.v;
        if (e.op === "-") return v.t === "float" ? float(-x) : this.checkInt(-x, e.line);
        if (e.op === "+") return v.t === "float" ? v : int(x);
        if (v.t === "float") throw this.err("TypeError", e.line, "~ only works on whole numbers.");
        return int(-x - 1);
      }
      case "bin": {
        const l = yield* this.eval(e.l, scope);
        const r = yield* this.eval(e.r, scope);
        return this.binop(e.op, l, r, e.line);
      }
      case "cmp": {
        let l = yield* this.eval(e.items[0], scope);
        for (let i = 0; i < e.ops.length; i++) {
          const r = yield* this.eval(e.items[i + 1], scope);
          if (!this.compare(e.ops[i], l, r, e.line)) return FALSE;
          l = r;
        }
        return TRUE;
      }
      case "ifexp":
        return truthy(yield* this.eval(e.c, scope)) ? yield* this.eval(e.a, scope) : yield* this.eval(e.b, scope);
      case "list": {
        const items: Val[] = [];
        for (const x of e.items) items.push(yield* this.eval(x, scope));
        return { t: "list", items };
      }
      case "tuple": {
        const items: Val[] = [];
        for (const x of e.items) items.push(yield* this.eval(x, scope));
        return { t: "tuple", items };
      }
      case "dict": {
        // BUILD_MAP n: the table starts with one slot per item
        const d = newDict(e.items.length);
        for (const [ke, ve] of e.items) {
          const k = yield* this.eval(ke, scope);
          const v = yield* this.eval(ve, scope);
          dictSet(d, this.key(k, e.line), v);
        }
        return d;
      }
      case "comp": {
        const it = yield* this.eval(e.iter, scope);
        const names = new Set<string>();
        const collect = (t: Expr) => {
          if (t.k === "name") names.add(t.name);
          else if (t.k === "tuple" || t.k === "list") t.items.forEach(collect);
        };
        collect(e.target);
        const inner = new Scope({ locals: names, globals: new Set() }, scope);
        const items: Val[] = [];
        for (const x of this.iterate(it, e.line)) {
          yield* this.store(e.target, x, inner);
          if (e.cond && !truthy(yield* this.eval(e.cond, inner))) continue;
          items.push(yield* this.eval(e.e, inner));
          yield* this.tick();
        }
        return { t: "list", items };
      }
      case "lambda": {
        const defaults: (Val | null)[] = [];
        for (const p of e.params) defaults.push(p.def ? yield* this.eval(p.def, scope) : null);
        return {
          t: "func",
          name: "<lambda>",
          params: e.params,
          defaults,
          body: e.body,
          locals: new Set(e.params.map((p) => p.name)),
          globals: new Set(),
          closure: scope,
        };
      }
      case "attr": {
        const obj = yield* this.eval(e.obj, scope);
        return this.getAttr(obj, e.name, e.line, false)!;
      }
      case "index": {
        const obj = yield* this.eval(e.obj, scope);
        const i = yield* this.eval(e.idx, scope);
        if (obj.t === "list" || obj.t === "tuple") return obj.items[this.index(obj.items.length, i, e.line, obj.t)];
        if (obj.t === "dict") {
          const v = dictGet(obj, this.key(i, e.line));
          if (v === undefined) throw this.keyError(i, e.line);
          return v;
        }
        if (obj.t === "str") return str(obj.s[this.index(obj.s.length, i, e.line, "string")]);
        if (obj.t === "range") {
          const k = this.index(rangeLen(obj), i, e.line, "range");
          return int(obj.start + k * obj.step);
        }
        throw this.err("TypeError", e.line, `${describe(obj)} can't be indexed with [ ].`);
      }
      case "slice": {
        const obj = yield* this.eval(e.obj, scope);
        const len = obj.t === "str" ? obj.s.length : obj.t === "list" || obj.t === "tuple" ? obj.items.length : -1;
        if (len < 0) throw this.err("TypeError", e.line, `${describe(obj)} can't be sliced with [a:b].`);
        const lo = e.lo ? yield* this.eval(e.lo, scope) : NONE;
        const hi = e.hi ? yield* this.eval(e.hi, scope) : NONE;
        const st = e.step ? yield* this.eval(e.step, scope) : NONE;
        const idx = this.sliceIdx(len, lo, hi, st, e.line);
        if (obj.t === "str") return str(idx.map((k) => obj.s[k]).join(""));
        return { t: (obj as { t: "list" | "tuple" }).t, items: idx.map((k) => (obj as { items: Val[] }).items[k]) };
      }
      case "call": {
        const fn = yield* this.eval(e.fn, scope);
        const args: Val[] = [];
        for (const a of e.args) args.push(yield* this.eval(a, scope));
        const kw = new Map<string, Val>();
        for (const k of e.kw) kw.set(k.name, yield* this.eval(k.e, scope));
        this.line = e.line;
        return yield* this.call(fn, args, kw, e.line, e.fn);
      }
    }
  }

  private index(len: number, i: Val, line: number, what: string): number {
    if (i.t !== "int" && i.t !== "bool") throw this.err("TypeError", line, `${what} indices must be whole numbers, not ${typeName(i)}.`);
    let k = i.t === "bool" ? (i.v ? 1 : 0) : i.v;
    if (k < 0) k += len;
    if (k < 0 || k >= len)
      throw this.err("IndexError", line, `${what} index out of range. It has ${len} item${len === 1 ? "" : "s"}, so use 0 to ${len - 1} (or -1 for the last).`);
    return k;
  }
  private sliceIdx(len: number, lo: Val, hi: Val, st: Val, line: number): number[] {
    const n = (v: Val, d: number) => (v.t === "none" ? d : this.intArg(v, line, "a slice"));
    const step = n(st, 1);
    if (step === 0) throw this.err("ValueError", line, "a slice step can't be zero.");
    const clamp = (x: number, lowB: number, highB: number) => Math.min(highB, Math.max(lowB, x < 0 ? x + len : x));
    const out: number[] = [];
    if (step > 0) {
      const a = lo.t === "none" ? 0 : clamp(n(lo, 0), 0, len);
      const b = hi.t === "none" ? len : clamp(n(hi, len), 0, len);
      for (let k = a; k < b; k += step) out.push(k);
    } else {
      const a = lo.t === "none" ? len - 1 : clamp(n(lo, 0), -1, len - 1);
      const b = hi.t === "none" ? -1 : clamp(n(hi, 0), -1, len - 1);
      for (let k = a; k > b; k += step) out.push(k);
    }
    return out;
  }

  *iterate(v: Val, line: number): Generator<Val, void, void> {
    switch (v.t) {
      case "range":
        if (v.step > 0) for (let i = v.start; i < v.stop; i += v.step) yield int(i);
        else for (let i = v.start; i > v.stop; i += v.step) yield int(i);
        return;
      case "list":
      case "tuple":
        for (let i = 0; i < v.items.length; i++) yield v.items[i];
        return;
      case "str":
        for (const c of v.s) yield str(c);
        return;
      case "dict":
        for (const e of dictEntries(v)) yield e.k;
        return;
      case "view":
        yield* viewItems(v);
        return;
      default:
        throw this.err(
          "TypeError",
          line,
          v.t === "int"
            ? `a for loop can't go through the number ${v.v}. To repeat ${v.v} times, write for i in range(${v.v}):`
            : `${describe(v)} can't be looped over.`,
        );
    }
  }

  // ---------------------------------------------------------------- operators
  binop(op: string, a: Val, b: Val, line: number): Val {
    const isNum = (v: Val) => v.t === "int" || v.t === "float" || v.t === "bool";
    if (isNum(a) && isNum(b)) {
      const x = a.t === "bool" ? (a.v ? 1 : 0) : (a as { v: number }).v;
      const y = b.t === "bool" ? (b.v ? 1 : 0) : (b as { v: number }).v;
      const fl = a.t === "float" || b.t === "float";
      const zero = (what: string) => this.err("ZeroDivisionError", line, `divide by zero. ${what} can't be divided by 0.`);
      switch (op) {
        case "+":
          return fl ? float(x + y) : this.checkInt(x + y, line);
        case "-":
          return fl ? float(x - y) : this.checkInt(x - y, line);
        case "*":
          return fl ? float(x * y) : this.checkInt(x * y, line);
        case "/":
          if (y === 0) throw zero("A number");
          return float(x / y);
        case "//":
          if (y === 0) throw zero("A number");
          return fl ? float(Math.floor(x / y)) : int(Math.floor(x / y));
        case "%": {
          if (y === 0) throw zero("A number");
          if (!fl) {
            const r = ((x % y) + y) % y;
            return int(r === 0 ? 0 : r);
          }
          let r = x % y;
          if (r !== 0 && r < 0 !== y < 0) r += y;
          return float(r);
        }
        case "**":
          if (!fl && y >= 0) return this.checkInt(x ** y, line);
          if (x === 0 && y < 0) throw this.err("ZeroDivisionError", line, "0 can't be raised to a negative power.");
          return float(x ** y);
        case "<<":
        case ">>":
        case "&":
        case "|":
        case "^": {
          if (fl) throw this.err("TypeError", line, `${op} only works on whole numbers, not floats.`);
          const X = BigInt(x);
          const Y = BigInt(y);
          if ((op === "<<" || op === ">>") && y < 0) throw this.err("ValueError", line, "negative shift count.");
          const r = op === "<<" ? X << Y : op === ">>" ? X >> Y : op === "&" ? X & Y : op === "|" ? X | Y : X ^ Y;
          return this.checkInt(Number(r), line);
        }
      }
    }
    if (op === "+") {
      if (a.t === "str" && b.t === "str") return str(a.s + b.s);
      if (a.t === "list" && b.t === "list") return { t: "list", items: [...a.items, ...b.items] };
      if (a.t === "tuple" && b.t === "tuple") return { t: "tuple", items: [...a.items, ...b.items] };
      if ((a.t === "str" && isNum(b)) || (isNum(a) && b.t === "str"))
        throw this.err(
          "TypeError",
          line,
          `can't add text and a number with +. Turn the number into text with str(…), like "Value: " + str(x), or use an f-string: f"Value: {x}".`,
        );
    }
    if (op === "*") {
      const rep = (s: Val, n: Val) => {
        const k = Math.max(0, this.intArg(n, line, "repeating with *"));
        if (s.t === "str") return str(s.s.repeat(k));
        const items: Val[] = [];
        for (let i = 0; i < k; i++) items.push(...(s as { items: Val[] }).items);
        return { t: s.t as "list" | "tuple", items };
      };
      if ((a.t === "str" || a.t === "list" || a.t === "tuple") && (b.t === "int" || b.t === "bool")) return rep(a, b);
      if ((b.t === "str" || b.t === "list" || b.t === "tuple") && (a.t === "int" || a.t === "bool")) return rep(b, a);
    }
    if (op === "%" && a.t === "str") return str(this.percent(a.s, b, line));
    if (op === "|" && a.t === "dict" && b.t === "dict") {
      const out = dictCopy(a);
      for (const e of dictEntries(b)) dictSet(out, e.k, e.v);
      return out;
    }
    throw this.err("TypeError", line, `unsupported types for ${op}: '${typeName(a)}' and '${typeName(b)}'.`);
  }

  private percent(fmt: string, arg: Val, line: number): string {
    const args = arg.t === "tuple" ? [...arg.items] : [arg];
    let k = 0;
    const out = fmt.replace(/%([-+ 0#]*)(\d+)?(?:\.(\d+))?([sdifrxXeEgGc%])/g, (_m, flags: string, w: string, p: string, ty: string) => {
      if (ty === "%") return "%";
      const v = args[k++];
      if (!v) throw this.err("TypeError", line, "not enough values for the % format: add one for each %d, %s or %f.");
      const align = flags.includes("-") ? "<" : "";
      const zero = flags.includes("0") && !align ? "0" : "";
      const sign = flags.includes("+") ? "+" : "";
      const conv = ty === "i" ? "d" : ty === "r" ? "s" : ty;
      const spec = `${align}${sign}${zero}${w ?? ""}${p !== undefined ? "." + p : ""}${conv === "s" ? "" : conv}`;
      let val = ty === "r" ? str(repr(v)) : v;
      if ((conv === "d" || conv === "x" || conv === "X") && val.t === "float") val = int(Math.trunc(val.v));
      return formatSpec(val, spec, (m) => this.err("TypeError", line, m));
    });
    if (k < args.length) throw this.err("TypeError", line, "too many values for the % format: there are more values than %d / %s / %f markers.");
    return out;
  }

  private equal(a: Val, b: Val): boolean {
    const isNum = (v: Val) => v.t === "int" || v.t === "float" || v.t === "bool";
    if (isNum(a) && isNum(b)) {
      const x = a.t === "bool" ? (a.v ? 1 : 0) : (a as { v: number }).v;
      const y = b.t === "bool" ? (b.v ? 1 : 0) : (b as { v: number }).v;
      return x === y;
    }
    if (a.t === "str" && b.t === "str") return a.s === b.s;
    if (a.t === "none" || b.t === "none") return a.t === b.t;
    if ((a.t === "list" && b.t === "list") || (a.t === "tuple" && b.t === "tuple"))
      return a.items.length === b.items.length && a.items.every((x, i) => this.equal(x, b.items[i]));
    if (a.t === "range" && b.t === "range") return a.start === b.start && a.stop === b.stop && a.step === b.step;
    if (a.t === "dict" && b.t === "dict") {
      if (a.used !== b.used) return false;
      return dictEntries(a).every((e) => {
        const o = dictGet(b, e.k);
        return o !== undefined && this.equal(e.v, o);
      });
    }
    if (a.t === "class" && b.t === "class") return a.name === b.name;
    if (a.t === "obj" && b.t === "obj" && a.cls === "Pin" && b.cls === "Pin") return a.data.gpio === b.data.gpio;
    return a === b;
  }

  private compare(op: string, a: Val, b: Val, line: number): boolean {
    switch (op) {
      case "==":
        return this.equal(a, b);
      case "!=":
        return !this.equal(a, b);
      case "is":
      case "is not": {
        const same = a === b || (a.t === "none" && b.t === "none") || (a.t === "bool" && b.t === "bool" && a.v === b.v) || (a.t === "int" && b.t === "int" && a.v === b.v);
        return op === "is" ? same : !same;
      }
      case "in":
      case "not in": {
        let found: boolean;
        if (b.t === "str") {
          if (a.t !== "str") throw this.err("TypeError", line, "in on text needs text on the left, like 'a' in word.");
          found = b.s.includes(a.s);
        } else if (b.t === "list" || b.t === "tuple") found = b.items.some((x) => this.equal(x, a));
        else if (b.t === "dict" || (b.t === "view" && b.kind === "keys")) found = findSlot(b.t === "dict" ? b : b.d, this.key(a, line)) >= 0;
        else if (b.t === "range") {
          const x = a.t === "int" ? a.v : NaN;
          found = Number.isInteger(x) && rangeLen(b) > 0 && (x - b.start) % b.step === 0 && (b.step > 0 ? x >= b.start && x < b.stop : x <= b.start && x > b.stop);
        } else throw this.err("TypeError", line, `${describe(b)} can't be searched with in.`);
        return op === "in" ? found : !found;
      }
    }
    const isNum = (v: Val) => v.t === "int" || v.t === "float" || v.t === "bool";
    let x: number | string;
    let y: number | string;
    if (isNum(a) && isNum(b)) {
      x = a.t === "bool" ? (a.v ? 1 : 0) : (a as { v: number }).v;
      y = b.t === "bool" ? (b.v ? 1 : 0) : (b as { v: number }).v;
    } else if (a.t === "str" && b.t === "str") {
      x = a.s;
      y = b.s;
    } else if ((a.t === "list" && b.t === "list") || (a.t === "tuple" && b.t === "tuple")) {
      const n = Math.min(a.items.length, b.items.length);
      for (let i = 0; i < n; i++) if (!this.equal(a.items[i], b.items[i])) return this.compare(op, a.items[i], b.items[i], line);
      x = a.items.length;
      y = b.items.length;
    } else {
      const hint = a.t === "str" || b.t === "str" ? " Turn text into a number with int(…) or float(…) first." : "";
      throw this.err("TypeError", line, `can't compare ${describe(a)} and ${describe(b)} with ${op}.${hint}`);
    }
    switch (op) {
      case "<":
        return x < y;
      case ">":
        return x > y;
      case "<=":
        return x <= y;
      default:
        return x >= y;
    }
  }

  // ---------------------------------------------------------------- calls
  private *call(fn: Val, args: Val[], kw: Map<string, Val>, line: number, src?: Expr): Generator<void, Val, void> {
    switch (fn.t) {
      case "builtin":
      case "method":
        return yield* fn.fn(args, kw, line);
      case "class":
        return yield* fn.make(args, kw, line);
      case "func":
        return yield* this.callFunc(fn, args, kw, line);
      case "obj":
        if (fn.cls === "Pin") return yield* this.pinValue(fn, args, line);
        break;
    }
    const what = src ? exprText(src) : repr(fn);
    throw this.err("TypeError", line, `${what} is ${describe(fn)}, which can't be called with ( ).`);
  }

  private *callFunc(f: Val & { t: "func" }, args: Val[], kw: Map<string, Val>, line: number): Generator<void, Val, void> {
    if (this.depth >= MAX_DEPTH) throw this.err("RuntimeError", line, `maximum recursion depth exceeded. Does ${f.name}() call itself forever?`);
    const scope = new Scope({ locals: f.locals, globals: f.globals }, f.closure as Scope);
    const ps: Param[] = f.params;
    if (args.length > ps.length)
      throw this.err("TypeError", line, `${f.name}() takes ${ps.length} argument${ps.length === 1 ? "" : "s"}, but ${args.length} were given.`);
    ps.forEach((p, i) => {
      let v: Val | null | undefined = i < args.length ? args[i] : kw.get(p.name);
      if (i < args.length && kw.has(p.name)) throw this.err("TypeError", line, `${f.name}() got two values for ${p.name}.`);
      if (v === undefined) v = f.defaults[i];
      if (!v) throw this.err("TypeError", line, `${f.name}() is missing a value for ${p.name}.`);
      scope.vars.set(p.name, v);
    });
    for (const k of kw.keys()) if (!ps.some((p) => p.name === k)) throw this.err("TypeError", line, `${f.name}() has no parameter called ${k}.`);
    this.depth++;
    try {
      if (!Array.isArray(f.body)) return yield* this.eval(f.body, scope);
      const sig = yield* this.block(f.body, scope);
      if (sig === "break" || sig === "continue") throw this.err("SyntaxError", line, `${sig} only works inside a loop.`);
      return sig ? sig.ret : NONE;
    } finally {
      this.depth--;
    }
  }

  private getAttr(obj: Val, name: string, line: number, quiet: boolean): Val | null {
    const fail = (where: string, options: Iterable<string>) => {
      if (quiet) return null;
      const near = closest(name, options);
      throw this.err("AttributeError", line, `${where} has no attribute '${name}'.${near && near !== name ? ` Did you mean ${near}?` : ""}`);
    };
    switch (obj.t) {
      case "module": {
        const v = obj.attrs.get(name);
        return v ?? fail(`module '${obj.name}'`, obj.attrs.keys());
      }
      case "class": {
        const v = obj.attrs.get(name);
        return v ?? fail(`type object '${obj.name}'`, obj.attrs.keys());
      }
      case "obj": {
        const methods = obj.data.methods as Record<string, Native> | undefined;
        const m = methods?.[name];
        if (m) return { t: "method", name, self: obj, fn: m };
        const cls = this.classes.get(obj.cls);
        const c = cls?.attrs.get(name);
        if (c) return c;
        return fail(`'${obj.cls}' object`, [...Object.keys(methods ?? {}), ...(cls?.attrs.keys() ?? [])]);
      }
      case "list":
        return this.listMethod(obj, name, line) ?? fail("'list' object", LIST_METHODS);
      case "str":
        return this.strMethod(obj, name, line) ?? fail("'str' object", STR_METHODS);
      case "dict":
        return this.dictMethod(obj, name, line) ?? fail("'dict' object", DICT_METHODS);
      case "exc":
        if (name === "args") return { t: "tuple", items: obj.msg ? [str(obj.msg)] : [] };
        return fail(`'${obj.type}' object`, ["args"]);
      default:
        return fail(`'${typeName(obj)}' object`, []);
    }
  }

  private listMethod(l: Val & { t: "list" }, name: string, line: number): Val | null {
    const m = (fn: (a: Val[], kw: Map<string, Val>) => Val): Val => ({
      t: "method",
      name,
      self: l,
       
      fn: function* (a, kw) {
        return fn(a, kw);
      },
    });
    switch (name) {
      case "append":
        return m((a) => (this.argc("append", a, 1, 1, line), l.items.push(a[0]), NONE));
      case "extend":
        return m((a) => {
          this.argc("extend", a, 1, 1, line);
          for (const x of [...this.iterate(a[0], line)]) l.items.push(x);
          return NONE;
        });
      case "insert":
        return m((a) => {
          this.argc("insert", a, 2, 2, line);
          let i = this.intArg(a[0], line, "insert");
          if (i < 0) i = Math.max(0, l.items.length + i);
          l.items.splice(Math.min(i, l.items.length), 0, a[1]);
          return NONE;
        });
      case "pop":
        return m((a) => {
          this.argc("pop", a, 0, 1, line);
          if (!l.items.length) throw this.err("IndexError", line, "pop from an empty list.");
          const i = a.length ? this.index(l.items.length, a[0], line, "list") : l.items.length - 1;
          return l.items.splice(i, 1)[0];
        });
      case "remove":
        return m((a) => {
          this.argc("remove", a, 1, 1, line);
          const i = l.items.findIndex((x) => this.equal(x, a[0]));
          if (i < 0) throw this.err("ValueError", line, `${repr(a[0])} isn't in the list.`);
          l.items.splice(i, 1);
          return NONE;
        });
      case "index":
        return m((a) => {
          this.argc("index", a, 1, 1, line);
          const i = l.items.findIndex((x) => this.equal(x, a[0]));
          if (i < 0) throw this.err("ValueError", line, `${repr(a[0])} isn't in the list.`);
          return int(i);
        });
      case "count":
        return m((a) => (this.argc("count", a, 1, 1, line), int(l.items.filter((x) => this.equal(x, a[0])).length)));
      case "clear":
        return m(() => ((l.items.length = 0), NONE));
      case "reverse":
        return m(() => (l.items.reverse(), NONE));
      case "sort":
        return m((a, kw) => {
          this.noKw("sort", kw, line, ["reverse"]);
          l.items.sort((x, y) => (this.compare("<", x, y, line) ? -1 : this.compare(">", x, y, line) ? 1 : 0));
          if (kw.get("reverse") && truthy(kw.get("reverse")!)) l.items.reverse();
          return NONE;
        });
      case "copy":
        return m(() => ({ t: "list", items: [...l.items] }));
    }
    return null;
  }

  /** A value checked to work as a dictionary key. */
  private key(k: Val, line: number): Val {
    try {
      hashOf(k);
    } catch (e) {
      if (!(e instanceof Unhashable)) throw e;
      throw this.err(
        "TypeError",
        line,
        `unsupported type for __hash__: '${e.type}'. A ${e.type === "list" ? "list" : "dictionary"} can change, so it can't be a dictionary key. Use a tuple ( ) or text instead.`,
      );
    }
    return k;
  }
  private keyError(k: Val, line: number) {
    const hint = k.t === "str" ? " Check the spelling (keys are case-sensitive), or use .get(key) to get None when it's missing." : " Use .get(key) to get None when it's missing, or check with: if key in d:";
    return this.err("KeyError", line, `${repr(k)} isn't a key in this dictionary.${hint}`);
  }
  /** dict.update(other, **kw), also used by dict(…). */
  private dictUpdate(d: Dict, src: Val | undefined, kw: Map<string, Val>, line: number) {
    if (src && src.t === "dict") {
      if (src !== d) for (const e of dictEntries(src)) dictSet(d, e.k, e.v);
    } else if (src) {
      for (const pair of [...this.iterate(src, line)]) {
        const kv = pair.t === "list" || pair.t === "tuple" || pair.t === "str" ? [...this.iterate(pair, line)] : null;
        if (!kv) throw this.err("TypeError", line, `${describe(pair)} can't be looped over. dict() and update() need pairs, like [("a", 1), ("b", 2)].`);
        if (kv.length !== 2) throw this.err("ValueError", line, "dict update sequence has wrong length. Each item needs exactly two parts: a key and a value.");
        dictSet(d, this.key(kv[0], line), kv[1]);
      }
    }
    for (const [k, v] of kw) dictSet(d, str(k), v);
  }

  private dictMethod(d: Dict, name: string, line: number): Val | null {
    const m = (fn: (a: Val[], kw: Map<string, Val>) => Val): Val => ({
      t: "method",
      name,
      self: d,
      fn: function* (a, kw) {
        return fn(a, kw);
      },
    });
    const noKw = (kw: Map<string, Val>) => this.noKw(name, kw, line);
    switch (name) {
      case "keys":
      case "values":
      case "items":
        return m((a, kw) => (noKw(kw), this.argc(name, a, 0, 0, line), { t: "view", kind: name, d }));
      case "get":
        return m((a, kw) => (noKw(kw), this.argc("get", a, 1, 2, line), dictGet(d, this.key(a[0], line)) ?? a[1] ?? NONE));
      case "pop":
        return m((a, kw) => {
          noKw(kw);
          this.argc("pop", a, 1, 2, line);
          const v = dictDelete(d, this.key(a[0], line));
          if (v !== undefined) return v;
          if (a.length === 2) return a[1];
          throw this.keyError(a[0], line);
        });
      case "popitem":
        return m((a, kw) => {
          noKw(kw);
          this.argc("popitem", a, 0, 0, line);
          const i = d.slots.findIndex((s) => s && s !== "del");
          if (i < 0) throw this.err("KeyError", line, "popitem(): dictionary is empty.");
          const s = d.slots[i] as { k: Val; v: Val };
          // popitem always leaves a tombstone
          d.slots[i] = "del";
          d.used--;
          return { t: "tuple", items: [s.k, s.v] };
        });
      case "setdefault":
        return m((a, kw) => {
          noKw(kw);
          this.argc("setdefault", a, 1, 2, line);
          const k = this.key(a[0], line);
          const v = dictGet(d, k);
          if (v !== undefined) return v;
          dictSet(d, k, a[1] ?? NONE);
          return a[1] ?? NONE;
        });
      case "update":
        return m((a, kw) => (this.argc("update", a, 0, 1, line), this.dictUpdate(d, a[0], kw, line), NONE));
      case "clear":
        return m((a, kw) => {
          noKw(kw);
          this.argc("clear", a, 0, 0, line);
          d.slots = [];
          d.used = 0;
          return NONE;
        });
      case "copy":
        return m((a, kw) => (noKw(kw), this.argc("copy", a, 0, 0, line), dictCopy(d)));
    }
    return null;
  }

  private strMethod(s: Val & { t: "str" }, name: string, line: number): Val | null {
    const m = (fn: (a: Val[], kw: Map<string, Val>) => Val): Val => ({
      t: "method",
      name,
      self: s,
       
      fn: function* (a, kw) {
        return fn(a, kw);
      },
    });
    const text = (v: Val, what: string) => {
      if (v.t !== "str") throw this.err("TypeError", line, `${what} needs text, but got ${describe(v)}.`);
      return v.s;
    };
    switch (name) {
      case "format":
        return m((a, kw) => str(this.strFormat(s.s, a, kw, line)));
      case "upper":
        return m(() => str(s.s.toUpperCase()));
      case "lower":
        return m(() => str(s.s.toLowerCase()));
      case "strip":
      case "lstrip":
      case "rstrip":
        return m((a) => {
          const chars = a.length && a[0].t === "str" ? a[0].s : " \t\n\r\f\v";
          let i = 0;
          let j = s.s.length;
          if (name !== "rstrip") while (i < j && chars.includes(s.s[i])) i++;
          if (name !== "lstrip") while (j > i && chars.includes(s.s[j - 1])) j--;
          return str(s.s.slice(i, j));
        });
      case "split":
        return m((a) => {
          const parts = a.length && a[0].t !== "none" ? s.s.split(text(a[0], "split")) : s.s.split(/\s+/).filter((x) => x);
          return { t: "list", items: parts.map(str) };
        });
      case "join":
        return m((a) => {
          this.argc("join", a, 1, 1, line);
          return str([...this.iterate(a[0], line)].map((x) => text(x, "join")).join(s.s));
        });
      case "replace":
        return m((a) => (this.argc("replace", a, 2, 2, line), str(s.s.split(text(a[0], "replace")).join(text(a[1], "replace")))));
      case "startswith":
        return m((a) => bool(s.s.startsWith(text(a[0], "startswith"))));
      case "endswith":
        return m((a) => bool(s.s.endsWith(text(a[0], "endswith"))));
      case "find":
        return m((a) => int(s.s.indexOf(text(a[0], "find"))));
      case "count":
        return m((a) => int(s.s.split(text(a[0], "count")).length - 1));
      case "isdigit":
        return m(() => bool(/^[0-9]+$/.test(s.s)));
    }
    return null;
  }

  private strFormat(fmt: string, args: Val[], kw: Map<string, Val>, line: number): string {
    let auto = 0;
    return fmt.replace(/\{\{|\}\}|\{([^{}]*)\}/g, (whole, inner: string | undefined) => {
      if (whole === "{{") return "{";
      if (whole === "}}") return "}";
      const [field, ...specParts] = (inner ?? "").split(":");
      const spec = specParts.join(":");
      let v: Val | undefined;
      if (field === "") v = args[auto++];
      else if (/^\d+$/.test(field)) v = args[Number(field)];
      else v = kw.get(field);
      if (!v) throw this.err(field === "" || /^\d+$/.test(field) ? "IndexError" : "KeyError", line, `format() has no value for {${field}}. Give one value for each { }.`);
      return formatSpec(v, spec, (msg) => this.err("ValueError", line, msg));
    });
  }

  // ---------------------------------------------------------------- built-ins
  private classes = new Map<string, Val & { t: "class" }>();

  private setupBuiltins() {
    const B = this.builtins;
    const def = (name: string, fn: Native) => B.set(name, this.builtin(name, fn));
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;

    def("print", function* (a, kw, line) {
      self.noKw("print", kw, line, ["sep", "end"]);
      const sep = kw.has("sep") ? toStr(kw.get("sep")!) : " ";
      const end = kw.has("end") ? toStr(kw.get("end")!) : "\n";
      self.output(a.map(toStr).join(sep) + end);
      return NONE;
    });
    def("range", function* (a, kw, line) {
      self.noKw("range", kw, line);
      self.argc("range", a, 1, 3, line);
      const n = a.map((x) => self.intArg(x, line, "range()"));
      const [start, stop, step] = n.length === 1 ? [0, n[0], 1] : [n[0], n[1], n[2] ?? 1];
      if (step === 0) throw self.err("ValueError", line, "range() step can't be 0.");
      return { t: "range", start, stop, step };
    });
    def("len", function* (a, kw, line) {
      self.argc("len", a, 1, 1, line);
      const v = a[0];
      if (v.t === "str") return int(v.s.length);
      if (v.t === "list" || v.t === "tuple") return int(v.items.length);
      if (v.t === "range") return int(rangeLen(v));
      if (v.t === "dict") return int(v.used);
      if (v.t === "view") return int(v.d.used);
      throw self.err("TypeError", line, `${describe(v)} has no len().`);
    });
    def("int", function* (a, kw, line) {
      self.argc("int", a, 0, 2, line);
      if (!a.length) return int(0);
      const v = a[0];
      if (v.t === "str") {
        const base = a[1] ? self.intArg(a[1], line, "int()") : 10;
        const t = v.s.trim().replace(/_/g, "");
        const ok = base === 16 ? /^[-+]?(0x)?[0-9a-f]+$/i : base === 2 ? /^[-+]?(0b)?[01]+$/i : base === 8 ? /^[-+]?(0o)?[0-7]+$/i : /^[-+]?\d+$/;
        if (!ok.test(t)) throw self.err("ValueError", line, `invalid syntax for integer with base ${base}: ${repr(v)}.${/\./.test(t) ? " For text with a decimal point, use float(…) first." : ""}`);
        const neg = t.startsWith("-");
        const body = t.replace(/^[-+]/, "").replace(/^0[xbo]/i, "");
        return self.checkInt((neg ? -1 : 1) * parseInt(body, base), line);
      }
      if (v.t === "float") {
        if (!Number.isFinite(v.v)) throw self.err(Number.isNaN(v.v) ? "ValueError" : "OverflowError", line, "can't turn nan or inf into an int.");
        return self.checkInt(Math.trunc(v.v), line);
      }
      return int(self.num(v, line, "int()"));
    });
    def("float", function* (a, kw, line) {
      self.argc("float", a, 0, 1, line);
      if (!a.length) return float(0);
      const v = a[0];
      if (v.t === "str") {
        const t = v.s.trim().toLowerCase();
        const x = t === "inf" || t === "+inf" ? Infinity : t === "-inf" ? -Infinity : t === "nan" ? NaN : /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/.test(t) ? parseFloat(t) : null;
        if (x === null) throw self.err("ValueError", line, `can't turn ${repr(v)} into a float.`);
        return float(x);
      }
      return float(self.num(v, line, "float()"));
    });
    def("str", function* (a, kw, line) {
      self.argc("str", a, 0, 1, line);
      return str(a.length ? toStr(a[0]) : "");
    });
    def("repr", function* (a, kw, line) {
      self.argc("repr", a, 1, 1, line);
      return str(repr(a[0]));
    });
    def("bool", function* (a, kw, line) {
      self.argc("bool", a, 0, 1, line);
      return bool(a.length ? truthy(a[0]) : false);
    });
    def("abs", function* (a, kw, line) {
      self.argc("abs", a, 1, 1, line);
      const v = a[0];
      if (v.t === "float") return float(Math.abs(v.v));
      return int(Math.abs(self.num(v, line, "abs()")));
    });
    const minmax = (name: "min" | "max"): Native =>
      function* (a, kw, line) {
        self.noKw(name, kw, line);
        const items = a.length === 1 ? [...self.iterate(a[0], line)] : a;
        if (!items.length) throw self.err("ValueError", line, `${name}() got an empty list.`);
        let best = items[0];
        for (const x of items.slice(1)) if (self.compare(name === "min" ? "<" : ">", x, best, line)) best = x;
        return best;
      };
    def("min", minmax("min"));
    def("max", minmax("max"));
    def("sum", function* (a, kw, line) {
      self.argc("sum", a, 1, 2, line);
      let acc: Val = a[1] ?? int(0);
      for (const x of self.iterate(a[0], line)) acc = self.binop("+", acc, x, line);
      return acc;
    });
    def("round", function* (a, kw, line) {
      self.argc("round", a, 1, 2, line);
      const v = a[0];
      const x = self.num(v, line, "round()");
      const halfEven = (y: number) => {
        const r = Math.round(y);
        return Math.abs(y % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
      };
      if (a.length === 1 || a[1].t === "none") return v.t === "float" ? self.checkInt(halfEven(x), line) : v;
      const nd = self.intArg(a[1], line, "round()");
      if (v.t !== "float") return v;
      const f = 10 ** nd;
      return float(halfEven(x * f) / f);
    });
    def("list", function* (a, kw, line) {
      self.argc("list", a, 0, 1, line);
      return { t: "list", items: a.length ? [...self.iterate(a[0], line)] : [] };
    });
    def("tuple", function* (a, kw, line) {
      self.argc("tuple", a, 0, 1, line);
      return { t: "tuple", items: a.length ? [...self.iterate(a[0], line)] : [] };
    });
    def("dict", function* (a, kw, line) {
      self.argc("dict", a, 0, 1, line);
      const d = newDict();
      self.dictUpdate(d, a[0], kw, line);
      return d;
    });
    def("enumerate", function* (a, kw, line) {
      self.argc("enumerate", a, 1, 2, line);
      const start = a[1] ? self.intArg(a[1], line, "enumerate()") : kw.get("start") ? self.intArg(kw.get("start")!, line, "enumerate()") : 0;
      return { t: "list", items: [...self.iterate(a[0], line)].map((x, i) => ({ t: "tuple", items: [int(start + i), x] }) as Val) };
    });
    def("zip", function* (a, kw, line) {
      const lists = a.map((x) => [...self.iterate(x, line)]);
      const n = lists.length ? Math.min(...lists.map((l) => l.length)) : 0;
      return { t: "list", items: Array.from({ length: n }, (_, i) => ({ t: "tuple", items: lists.map((l) => l[i]) }) as Val) };
    });
    def("sorted", function* (a, kw, line) {
      self.argc("sorted", a, 1, 1, line);
      self.noKw("sorted", kw, line, ["reverse"]);
      const items = [...self.iterate(a[0], line)];
      items.sort((x, y) => (self.compare("<", x, y, line) ? -1 : self.compare(">", x, y, line) ? 1 : 0));
      if (kw.get("reverse") && truthy(kw.get("reverse")!)) items.reverse();
      return { t: "list", items };
    });
    def("reversed", function* (a, kw, line) {
      self.argc("reversed", a, 1, 1, line);
      return { t: "list", items: [...self.iterate(a[0], line)].reverse() };
    });
    def("divmod", function* (a, kw, line) {
      self.argc("divmod", a, 2, 2, line);
      return { t: "tuple", items: [self.binop("//", a[0], a[1], line), self.binop("%", a[0], a[1], line)] };
    });
    def("pow", function* (a, kw, line) {
      self.argc("pow", a, 2, 2, line);
      return self.binop("**", a[0], a[1], line);
    });
    const base = (name: string, b: number, prefix: string): Native =>
      function* (a, kw, line) {
        self.argc(name, a, 1, 1, line);
        const x = self.intArg(a[0], line, `${name}()`);
        return str((x < 0 ? "-" : "") + prefix + Math.abs(x).toString(b));
      };
    def("hex", base("hex", 16, "0x"));
    def("bin", base("bin", 2, "0b"));
    def("oct", base("oct", 8, "0o"));
    def("chr", function* (a, kw, line) {
      self.argc("chr", a, 1, 1, line);
      return str(String.fromCodePoint(self.intArg(a[0], line, "chr()")));
    });
    def("ord", function* (a, kw, line) {
      self.argc("ord", a, 1, 1, line);
      if (a[0].t !== "str" || [...a[0].s].length !== 1) throw self.err("TypeError", line, "ord() needs a single character, like ord('A').");
      return int(a[0].s.codePointAt(0)!);
    });
    def("isinstance", function* (a, kw, line) {
      self.argc("isinstance", a, 2, 2, line);
      const cls = a[1];
      const names = cls.t === "tuple" ? cls.items : [cls];
      return bool(
        names.some((c) => {
          if (c.t === "builtin") return typeName(a[0]) === c.name || (c.name === "int" && a[0].t === "bool");
          if (c.t === "class") return a[0].t === "obj" ? a[0].cls === c.name : a[0].t === "exc" ? excMatches(a[0].type, c.name) : false;
          return false;
        }),
      );
    });
    const notHere = (name: string, why: string) =>
      def(name, function* (a, kw, line) {
        throw self.err("NotImplementedError", line, why);
      });
    notHere("input", "input() waits for someone to type in the REPL, which this lab doesn't have. Use a button or a potentiometer for input.");
    notHere("open", "files aren't available in this lab.");
    notHere("exec", "exec() isn't available in this lab.");
    notHere("eval", "eval() isn't available in this lab.");
    B.set("__name__", str("__main__"));

    for (const name of Object.keys(EXC_PARENT)) {
      const cls: Val & { t: "class" } = {
        t: "class",
        name,
        exc: true,
        attrs: new Map(),
         
        make: function* (a) {
          return { t: "exc", type: name, msg: a.length ? toStr(a[0]) : "" };
        },
      };
      B.set(name, cls);
    }
  }

  output(text: string) {
    const all = this.serialPartial + text;
    const parts = all.split("\n");
    this.serialPartial = parts.pop()!;
    for (const p of parts) this.serial.push(p.replace(/\r$/, ""));
    if (this.serial.length > 400) this.serial.splice(0, this.serial.length - 300);
    this.serialVersion++;
  }

  // ---------------------------------------------------------------- modules
  private importModule(name: string, line: number): Val {
    const alias: Record<string, string> = { utime: "time", urandom: "random", umath: "math" };
    const key = alias[name] ?? name;
    const have = this.modules.get(key);
    if (have) return have;
    let mod: Val;
    switch (key) {
      case "machine":
        mod = this.machineModule();
        break;
      case "time":
        mod = this.timeModule();
        break;
      case "math":
        mod = this.mathModule();
        break;
      case "random":
        mod = this.randomModule();
        break;
      case "sys":
        mod = { t: "module", name: "sys", attrs: new Map([["platform", str("rp2")]]) };
        break;
      default: {
        const later: Record<string, string> = {
          rp2: "The rp2 module (PIO state machines) isn't simulated in this lab.",
          neopixel: "NeoPixel LED strips aren't simulated in this lab yet.",
          dht: "DHT temperature sensors aren't simulated in this lab yet.",
          network: "The plain Pico has no Wi-Fi, and networking isn't simulated here.",
          _thread: "Threads (the second core) aren't simulated in this lab.",
          asyncio: "asyncio isn't supported in this lab. Use a while True: loop with time.sleep.",
          uasyncio: "asyncio isn't supported in this lab. Use a while True: loop with time.sleep.",
          gc: "The gc module isn't simulated in this lab.",
          os: "The os module (files) isn't available in this lab.",
        };
        throw this.err("ImportError", line, `no module named '${name}'. ${later[key] ?? `This lab has machine, time, math and random.`}`);
      }
    }
    this.modules.set(key, mod);
    return mod;
  }

  private mod(name: string, entries: [string, Val][]): Val & { t: "module" } {
    return { t: "module", name, attrs: new Map(entries) };
  }

  private timeModule(): Val {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    const f = (name: string, fn: Native): [string, Val] => [name, this.builtin(name, fn)];
    const sleepUs = (us: number) => self.wait(self.t + us);
    const ticks = (v: number) => int(((Math.floor(v) % TICKS_PERIOD) + TICKS_PERIOD) % TICKS_PERIOD);
    return this.mod("time", [
      f("sleep", function* (a, kw, line) {
        self.argc("sleep", a, 1, 1, line);
        const s = self.num(a[0], line, "time.sleep()");
        if (s < 0) throw self.err("ValueError", line, "time.sleep() needs a positive number of seconds.");
        if (s >= 60)
          self.note(
            `sleep:${line}`,
            `time.sleep(${toStr(a[0])}) on line ${line} waits ${toStr(a[0])} seconds. In MicroPython, time.sleep counts in seconds; for milliseconds use time.sleep_ms(${toStr(a[0])}).`,
          );
        yield* sleepUs(s * 1e6);
        return NONE;
      }),
      f("sleep_ms", function* (a, kw, line) {
        self.argc("sleep_ms", a, 1, 1, line);
        const ms = self.intArg(a[0], line, "time.sleep_ms()");
        if (ms < 0) throw self.err("ValueError", line, "time.sleep_ms() needs a positive number.");
        yield* sleepUs(ms * 1000);
        return NONE;
      }),
      f("sleep_us", function* (a, kw, line) {
        self.argc("sleep_us", a, 1, 1, line);
        const us = self.intArg(a[0], line, "time.sleep_us()");
        if (us < 0) throw self.err("ValueError", line, "time.sleep_us() needs a positive number.");
        yield* sleepUs(us);
        return NONE;
      }),
       
      f("ticks_ms", function* (a, kw, line) {
        self.argc("ticks_ms", a, 0, 0, line);
        return ticks(self.t / 1000);
      }),
       
      f("ticks_us", function* (a, kw, line) {
        self.argc("ticks_us", a, 0, 0, line);
        return ticks(self.t);
      }),
       
      f("ticks_cpu", function* (a, kw, line) {
        self.argc("ticks_cpu", a, 0, 0, line);
        return ticks(self.t);
      }),
       
      f("ticks_diff", function* (a, kw, line) {
        self.argc("ticks_diff", a, 2, 2, line);
        const x = self.intArg(a[0], line, "ticks_diff()");
        const y = self.intArg(a[1], line, "ticks_diff()");
        const half = TICKS_PERIOD / 2;
        return int(((((x - y + half) % TICKS_PERIOD) + TICKS_PERIOD) % TICKS_PERIOD) - half);
      }),
       
      f("ticks_add", function* (a, kw, line) {
        self.argc("ticks_add", a, 2, 2, line);
        return ticks(self.intArg(a[0], line, "ticks_add()") + self.intArg(a[1], line, "ticks_add()"));
      }),
      f("time", function* (a, kw, line) {
        throw self.err("NotImplementedError", line, "time.time() reads the Pico's clock, which isn't simulated. Use time.ticks_ms() to measure how long things take.");
      }),
      f("localtime", function* (a, kw, line) {
        throw self.err("NotImplementedError", line, "time.localtime() reads the Pico's clock, which isn't simulated. Use time.ticks_ms() to measure how long things take.");
      }),
    ]);
  }

  private mathModule(): Val {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    const one = (name: string, fn: (x: number) => number, toInt = false): [string, Val] => [
      name,
       
      this.builtin(name, function* (a, kw, line) {
        self.argc(name, a, 1, 1, line);
        const x = self.num(a[0], line, `math.${name}()`);
        if ((name === "sqrt" && x < 0) || (name === "log" && x <= 0)) throw self.err("ValueError", line, `math domain error: math.${name}(${toStr(a[0])}) has no answer.`);
        const r = fn(x);
        return toInt ? self.checkInt(r, line) : float(r);
      }),
    ];
    return this.mod("math", [
      ["pi", float(Math.PI)],
      ["e", float(Math.E)],
      ["inf", float(Infinity)],
      ["nan", float(NaN)],
      one("sqrt", Math.sqrt),
      one("sin", Math.sin),
      one("cos", Math.cos),
      one("tan", Math.tan),
      one("asin", Math.asin),
      one("acos", Math.acos),
      one("atan", Math.atan),
      one("exp", Math.exp),
      one("log", Math.log),
      one("log10", Math.log10),
      one("fabs", Math.abs),
      one("floor", Math.floor, true),
      one("ceil", Math.ceil, true),
      one("trunc", Math.trunc, true),
      one("radians", (x) => (x * Math.PI) / 180),
      one("degrees", (x) => (x * 180) / Math.PI),
      [
        "atan2",
         
        this.builtin("atan2", function* (a, kw, line) {
          self.argc("atan2", a, 2, 2, line);
          return float(Math.atan2(self.num(a[0], line, "math.atan2()"), self.num(a[1], line, "math.atan2()")));
        }),
      ],
      [
        "pow",
         
        this.builtin("pow", function* (a, kw, line) {
          self.argc("pow", a, 2, 2, line);
          return float(self.num(a[0], line, "math.pow()") ** self.num(a[1], line, "math.pow()"));
        }),
      ],
      [
        "isnan",
         
        this.builtin("isnan", function* (a, kw, line) {
          self.argc("isnan", a, 1, 1, line);
          return bool(Number.isNaN(self.num(a[0], line, "math.isnan()")));
        }),
      ],
    ]);
  }

  private randomModule(): Val {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
     
    const f = (name: string, fn: (a: Val[], line: number) => Val): [string, Val] => [name, this.builtin(name, function* (a, kw, line) {
      return fn(a, line);
    })];
    return this.mod("random", [
      f("random", (a, line) => (self.argc("random", a, 0, 0, line), float(self.rand()))),
      f("uniform", (a, line) => {
        self.argc("uniform", a, 2, 2, line);
        const lo = self.num(a[0], line, "uniform()");
        return float(lo + (self.num(a[1], line, "uniform()") - lo) * self.rand());
      }),
      f("randint", (a, line) => {
        self.argc("randint", a, 2, 2, line);
        const lo = self.intArg(a[0], line, "randint()");
        const hi = self.intArg(a[1], line, "randint()");
        if (hi < lo) throw self.err("ValueError", line, "randint(a, b) needs a <= b.");
        return int(lo + Math.floor(self.rand() * (hi - lo + 1)));
      }),
      f("randrange", (a, line) => {
        self.argc("randrange", a, 1, 3, line);
        const n = a.map((x) => self.intArg(x, line, "randrange()"));
        const [start, stop, step] = n.length === 1 ? [0, n[0], 1] : [n[0], n[1], n[2] ?? 1];
        const len = rangeLen({ start, stop, step });
        if (len <= 0 || step === 0) throw self.err("ValueError", line, "randrange() got an empty range.");
        return int(start + step * Math.floor(self.rand() * len));
      }),
      f("choice", (a, line) => {
        self.argc("choice", a, 1, 1, line);
        const items = [...self.iterate(a[0], line)];
        if (!items.length) throw self.err("IndexError", line, "choice() got an empty list.");
        return items[Math.floor(self.rand() * items.length)];
      }),
      f("getrandbits", (a, line) => {
        self.argc("getrandbits", a, 1, 1, line);
        const k = self.intArg(a[0], line, "getrandbits()");
        if (k < 1 || k > 32) throw self.err("ValueError", line, "getrandbits() takes 1 to 32 bits.");
        return int(Math.floor(self.rand() * 2 ** k));
      }),
      f("seed", (a, line) => {
        self.argc("seed", a, 0, 1, line);
        self.seed = (a.length ? Math.abs(self.intArg(a[0], line, "seed()")) : 1) % 2147483648 || 1;
        return NONE;
      }),
    ]);
  }

  // ---------------------------------------------------------------- machine
  private gpioOf(v: Val, line: number, fn: string): number {
    if (v.t === "obj" && v.cls === "Pin") return v.data.gpio as number;
    if (v.t === "int") {
      if (v.v < 0 || v.v > 29) throw this.err("ValueError", line, `invalid pin ${v.v}. The Pico's GPIO pins are numbered 0 to 28 (GP0–GP28).`);
      return v.v;
    }
    if (v.t === "str") {
      if (v.s === "LED") return 25;
      const m = /^GP(?:IO)?(\d+)$/.exec(v.s);
      if (m && Number(m[1]) <= 29) return Number(m[1]);
      throw this.err("ValueError", line, `unknown named pin "${v.s}". Use a number like 15, a name like "GP15", or "LED".`);
    }
    throw this.err("TypeError", line, `${fn} needs a pin number (like 15) or a Pin, but got ${describe(v)}.`);
  }
  private state(g: number): PinState {
    let s = this.pinState.get(g);
    if (!s) {
      s = { mode: null, pull: null, latch: false };
      this.pinState.set(g, s);
    }
    return s;
  }
  private pinNote(g: number) {
    if (g === 23) this.note("gp23", "GP23 isn't on the header: inside the Pico it sets the power supply's mode, so it has nothing to drive on the breadboard.");
    if (g === 24) this.note("gp24", "GP24 isn't on the header: inside the Pico it senses whether USB power is there.");
    if (g === 29) this.note("gp29", "GP29 isn't on the header: inside the Pico it measures VSYS / 3 through the ADC.");
  }
  private ctlOf(g: number): PinCtl | null {
    const s = this.pinState.get(g);
    if (!s) return null;
    switch (s.mode) {
      case "out":
        return { mode: "output", high: s.latch };
      case "od":
        return s.latch ? (s.pull === "up" ? { mode: "pullup" } : s.pull === "down" ? { mode: "pulldown" } : { mode: "input" }) : { mode: "output", high: false };
      case "in":
      case null:
        return s.pull === "up" ? { mode: "pullup" } : s.pull === "down" ? { mode: "pulldown" } : { mode: "input" };
      case "adc":
        return { mode: "input" };
      case "pwm": {
        const ch = this.pwmChan.get(chanKey(g));
        const f = this.sliceFreq.get(slice(g));
        if (!ch || ch.kind === null || f === undefined) return { mode: "output", high: false };
        let duty = ch.kind === "u16" ? Math.min(65535, ch.duty) / 65535 : Math.min(1, (ch.duty * f) / 1e9);
        if (ch.invert) duty = 1 - duty;
        const pulse = (duty / f) * 1e6;
        if (f >= 40 && f <= 330 && pulse >= 400 && pulse <= 2600) return { mode: "servo", angle: servoAngle(pulse), duty };
        if (duty <= 0) return { mode: "output", high: false };
        if (duty >= 1) return { mode: "output", high: true };
        return { mode: "pwm", duty };
      }
    }
  }
  private syncPins() {
    const next: Record<string, PinCtl> = {};
    for (const g of [...this.pinState.keys()].sort((a, b) => a - b)) {
      const c = this.ctlOf(g);
      if (c) next[`GP${g}`] = c;
    }
    const json = JSON.stringify(next);
    if (json === this.pinsJson) return;
    this.pinsJson = json;
    this.pins = next;
    this.pinVersion++;
    // an output can be wired to a pin with an irq(): check it at the next statement
    if (this.irqs.size) {
      this.pollAt = Math.min(this.pollAt, this.t);
      this.refreshEv();
    }
  }
  private readPin(g: number, line: number): number {
    const name = `GP${g}`;
    if (!PICO_GPIO.includes(name)) {
      if (g === 24) return 1; // USB is plugged in
      return this.state(g).latch ? 1 : 0;
    }
    const r = this.io.read(name, this.pins);
    if (r.digital === "HIGH") return 1;
    if (r.digital === "LOW") return 0;
    this.note(
      `float:${name}`,
      r.digital === "floating"
        ? `${name} is floating: nothing connects it to 3V3 or GND, so value() gives random answers (line ${line}). Add Pin.PULL_UP or Pin.PULL_DOWN, or a resistor to GND.`
        : `${name} is between LOW and HIGH, so value() can give either answer.`,
    );
    return this.rand() < 0.5 ? 0 : 1;
  }

  private makePin(g: number): Val {
    const pins = (this.pinObjs ??= new Map());
    const have = pins.get(g);
    if (have) return have;
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    const obj: Val & { t: "obj" } = { t: "obj", cls: "Pin", data: { gpio: g } };
    const set = (on: boolean) => {
      self.state(g).latch = on;
      self.syncPins();
    };
     
    const m = (fn: (a: Val[], kw: Map<string, Val>, line: number) => Val): Native => function* (a, kw, line) {
      return fn(a, kw, line);
    };
    obj.data.methods = {
      value: function* (a: Val[], kw: Map<string, Val>, line: number) {
        return yield* self.pinValue(obj, a, line);
      },
      on: m((a, kw, line) => (self.argc("on", a, 0, 0, line), set(true), NONE)),
      high: m((a, kw, line) => (self.argc("high", a, 0, 0, line), set(true), NONE)),
      off: m((a, kw, line) => (self.argc("off", a, 0, 0, line), set(false), NONE)),
      low: m((a, kw, line) => (self.argc("low", a, 0, 0, line), set(false), NONE)),
      toggle: m((a, kw, line) => (self.argc("toggle", a, 0, 0, line), set(!self.state(g).latch), NONE)),
      init: m((a, kw, line) => (self.pinInit(g, a, kw, line), NONE)),
      irq: m((a, kw, line) => self.pinIrq(g, obj, a, kw, line)),
    } satisfies Record<string, Native>;
    obj.data.repr = () => {
      const s = self.pinState.get(g);
      const mode = s?.mode === "out" ? "OUT" : s?.mode === "od" ? "OPEN_DRAIN" : s?.mode === "pwm" ? "ALT, alt=PWM" : s?.mode === "adc" ? "IN" : "IN";
      const pull = s?.pull === "up" ? ", pull=PULL_UP" : s?.pull === "down" ? ", pull=PULL_DOWN" : "";
      return `Pin(GPIO${g}, mode=${mode}${pull})`;
    };
    pins.set(g, obj);
    return obj;
  }
  private pinObjs: Map<number, Val> | undefined;

  /** pin.irq(handler=None, trigger=IRQ_FALLING | IRQ_RISING, hard=False) (ports/rp2/machine_pin.c). */
  private pinIrq(g: number, pin: Val, a: Val[], kw: Map<string, Val>, line: number): Val {
    this.noKw("irq", kw, line, ["handler", "trigger", "hard"]);
    if (a.length > 3) throw this.err("TypeError", line, "irq() takes the handler, then the trigger, like pin.irq(handler=pressed, trigger=Pin.IRQ_FALLING).");
    let q = this.irqs.get(g);
    if (!q) {
      q = { pin, handler: NONE, trigger: 0, last: null, flags: 0 };
      this.irqs.set(g, q);
    }
    if (a.length || kw.size) {
      const handler = a[0] ?? kw.get("handler") ?? NONE;
      const tv = a[1] ?? kw.get("trigger");
      const trigger = tv ? this.intArg(tv, line, "irq() trigger") : IRQ_FALLING | IRQ_RISING;
      if (trigger & ~(IRQ_FALLING | IRQ_RISING))
        throw this.err("NotImplementedError", line, "level interrupts aren't simulated in this lab. Use trigger=Pin.IRQ_FALLING, Pin.IRQ_RISING, or both joined with |.");
      if (handler.t !== "none" && !["func", "builtin", "method", "class"].includes(handler.t))
        this.note(`irqfn:${line}`, `The irq() handler on line ${line} is ${describe(handler)}, which can't be called. Pass the function's name without brackets: handler=pressed, not handler=pressed().`);
      if (truthy(a[2] ?? kw.get("hard") ?? FALSE))
        this.note("hard", "hard=True runs the handler the instant the pin changes on a real Pico. The simulator runs every handler like a soft one, between two lines of the program.");
      q.handler = handler;
      q.trigger = trigger;
      q.flags = 0;
      q.last = this.level(g);
      this.pollAt = Math.min(this.pollAt, this.t + IRQ_POLL_US);
      this.refreshEv();
    }
    const st = q;
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    return {
      t: "obj",
      cls: "irq",
      data: {
        repr: () => "<irq>",
        methods: {
          flags: function* (args: Val[], k: Map<string, Val>, l: number) {
            self.argc("flags", args, 0, 0, l);
            return int(st.flags);
          },
          trigger: function* (args: Val[], k: Map<string, Val>, l: number) {
            self.argc("trigger", args, 0, 1, l);
            const old = int(st.trigger);
            if (args.length) {
              st.trigger = self.intArg(args[0], l, "trigger()");
              st.flags = 0;
              self.refreshEv();
            }
            return old;
          },
        } satisfies Record<string, Native>,
      },
    };
  }

  /** machine.Timer(-1, mode=…, period=… or freq=…, callback=…) (ports/rp2/machine_timer.c). */
  private timerObject(): Val {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    const obj: Val & { t: "obj" } = { t: "obj", cls: "Timer", data: {} };
    const st: TimerState = { obj, cb: NONE, period: 0, periodic: false, next: 0, on: false };
    obj.data.timer = st;
    obj.data.repr = () => `Timer(mode=${st.periodic ? "PERIODIC" : "ONE_SHOT"}, tick_hz=1000000, period=${st.period})`;
    obj.data.methods = {
      init: function* (a: Val[], kw: Map<string, Val>, line: number) {
        self.timerInit(st, a, kw, line);
        return NONE;
      },
      deinit: function* (a: Val[], kw: Map<string, Val>, line: number) {
        self.argc("deinit", a, 0, 0, line);
        st.on = false;
        self.timers.delete(st);
        self.refreshEv();
        return NONE;
      },
    } satisfies Record<string, Native>;
    return obj;
  }

  private timerInit(st: TimerState, a: Val[], kw: Map<string, Val>, line: number) {
    if (a.length) throw this.err("TypeError", line, "Timer settings are given by name, like init(mode=Timer.PERIODIC, period=500, callback=blink).");
    this.noKw("init", kw, line, ["mode", "callback", "period", "tick_hz", "freq", "hard"]);
    const mode = kw.get("mode");
    st.periodic = mode ? this.intArg(mode, line, "Timer mode") !== 0 : true;
    const freq = kw.get("freq");
    let us: number;
    if (freq && freq.t !== "none") {
      const f = Math.fround(this.num(freq, line, "Timer freq"));
      if (!(f > 0)) throw this.err("ValueError", line, "a Timer's freq has to be more than 0 (it counts calls per second).");
      us = Math.floor(Math.fround(1e6 / f));
    } else {
      const period = kw.has("period") ? this.intArg(kw.get("period")!, line, "Timer period") : 0xffffffff;
      const hz = kw.has("tick_hz") ? this.intArg(kw.get("tick_hz")!, line, "Timer tick_hz") : 1000;
      if (hz <= 0) throw this.err("ValueError", line, "tick_hz has to be more than 0.");
      if (period < 0) throw this.err("OverflowError", line, "a Timer's period can't be negative.");
      us = Math.floor((period * 1e6) / hz);
    }
    st.period = Math.max(1, us);
    st.cb = kw.get("callback") ?? NONE;
    if (st.cb.t !== "none" && !["func", "builtin", "method", "class"].includes(st.cb.t))
      this.note(`timerfn:${line}`, `The Timer callback on line ${line} is ${describe(st.cb)}, which can't be called. Pass the function's name without brackets: callback=blink, not callback=blink().`);
    if (kw.get("hard") && truthy(kw.get("hard")!))
      this.note("hard", "hard=True runs the callback the instant it is due on a real Pico. The simulator runs every callback like a soft one, between two lines of the program.");
    if (!kWithCb(kw)) this.note("timernocb", "This Timer has no callback=, so nothing happens when it runs out. Give it a function: callback=blink.");
    st.next = this.t + st.period;
    st.on = true;
    this.timers.add(st);
    this.refreshEv();
  }

  private *pinValue(obj: Val & { t: "obj" }, a: Val[], line: number): Generator<void, Val, void> {
    const g = obj.data.gpio as number;
    this.argc("value", a, 0, 1, line);
    if (a.length) {
      this.state(g).latch = truthy(a[0]);
      this.syncPins();
      return NONE;
    }
    return int(this.readPin(g, line));
  }

  private pinInit(g: number, a: Val[], kw: Map<string, Val>, line: number) {
    this.noKw("Pin", kw, line, ["mode", "pull", "value", "drive", "alt"]);
    if (a.length > 3) throw this.err("TypeError", line, "Pin() takes the pin, then the mode, then the pull, like Pin(15, Pin.IN, Pin.PULL_UP).");
    const mode = a[0] ?? kw.get("mode");
    const pull = a[1] ?? kw.get("pull");
    const value = kw.get("value");
    const s = this.state(g);
    this.pinNote(g);
    if (value && value.t !== "none") s.latch = truthy(value);
    if (mode && mode.t !== "none") {
      const m = this.intArg(mode, line, "Pin() mode");
      if (m === 0) s.mode = "in";
      else if (m === 1) s.mode = "out";
      else if (m === 2) s.mode = "od";
      else throw this.err("ValueError", line, "this lab supports the pin modes Pin.IN, Pin.OUT and Pin.OPEN_DRAIN.");
      // a pin taken back from PWM stops being a PWM output
    }
    // the rp2 port sets the pulls every time: no pull given means no pull
    if (pull && pull.t !== "none") {
      const p = this.intArg(pull, line, "Pin() pull");
      if (p === 1) s.pull = "up";
      else if (p === 2) s.pull = "down";
      else if (p === 0) s.pull = null;
      else throw this.err("ValueError", line, "the pull has to be Pin.PULL_UP, Pin.PULL_DOWN or None.");
    } else s.pull = null;
    this.syncPins();
  }

  private machineModule(): Val {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    const consts = (entries: [string, number][]) => entries.map(([k, v]) => [k, int(v)] as [string, Val]);
    const pinCls: Val & { t: "class" } = {
      t: "class",
      name: "Pin",
      attrs: new Map(
        consts([
          ["IN", 0],
          ["OUT", 1],
          ["OPEN_DRAIN", 2],
          ["ALT", 3],
          ["PULL_UP", 1],
          ["PULL_DOWN", 2],
          ["IRQ_FALLING", 4],
          ["IRQ_RISING", 8],
        ]),
      ),
       
      make: function* (a, kw, line) {
        if (!a.length) throw self.err("TypeError", line, "Pin() needs a pin number, like Pin(15) or Pin(\"LED\").");
        const g = self.gpioOf(a[0], line, "Pin()");
        const obj = self.makePin(g);
        if (a.length > 1 || kw.size) self.pinInit(g, a.slice(1), kw, line);
        return obj;
      },
    };
    this.classes.set("Pin", pinCls);

    const pwmCls: Val & { t: "class" } = {
      t: "class",
      name: "PWM",
      attrs: new Map(),
       
      make: function* (a, kw, line) {
        self.argc("PWM", a, 1, 2, line);
        self.noKw("PWM", kw, line, ["freq", "duty_u16", "duty_ns", "invert"]);
        const g = self.gpioOf(a[0], line, "PWM()");
        self.pinNote(g);
        const key = chanKey(g);
        const ch: PwmChan = { kind: null, duty: 0, invert: false };
        self.pwmChan.set(key, ch);
        const obj = self.pwmObject(g);
        self.pwmInit(g, a[1] ?? kw.get("freq"), kw, line);
        // gpio_set_function(gpio, GPIO_FUNC_PWM)
        self.state(g).mode = "pwm";
        self.syncPins();
        return obj;
      },
    };
    this.classes.set("PWM", pwmCls);

    const adcCls: Val & { t: "class" } = {
      t: "class",
      name: "ADC",
      attrs: new Map([["CORE_TEMP", int(4)]]),
       
      make: function* (a, kw, line) {
        self.argc("ADC", a, 1, 1, line);
        const src = a[0];
        let channel: number;
        if (src.t === "int" && src.v >= 0 && src.v <= 4) channel = src.v;
        else {
          const g = self.gpioOf(src, line, "ADC()");
          if (g < 26 || g > 29)
            throw self.err("ValueError", line, `Pin doesn't have ADC capabilities. GP${g} is digital only; the analog inputs are GP26, GP27 and GP28.`);
          channel = g - 26;
          // the pin is set to high impedance for the ADC
          self.state(g).mode = "adc";
          self.state(g).pull = null;
          self.syncPins();
        }
        const obj: Val & { t: "obj" } = {
          t: "obj",
          cls: "ADC",
          data: {
            channel,
            repr: () => `<ADC channel=${channel}>`,
            methods: {
               
              read_u16: function* (args: Val[], k: Map<string, Val>, l: number) {
                self.argc("read_u16", args, 0, 0, l);
                return int(self.readAdc(channel, l));
              },
              read: function* (args: Val[], k: Map<string, Val>, l: number) {
                throw self.err("AttributeError", l, "'ADC' object has no attribute 'read'. On the Pico, use read_u16(): it gives 0 to 65535.");
              },
            } satisfies Record<string, Native>,
          },
        };
        return obj;
      },
    };
    this.classes.set("ADC", adcCls);

    const timerCls: Val & { t: "class" } = {
      t: "class",
      name: "Timer",
      attrs: new Map(
        consts([
          ["ONE_SHOT", 0],
          ["PERIODIC", 1],
        ]),
      ),
      make: function* (a, kw, line) {
        if (a.length > 1) throw self.err("TypeError", line, "Timer settings are given by name, like Timer(mode=Timer.PERIODIC, period=500, callback=blink).");
        const id = a.length ? self.intArg(a[0], line, "Timer()") : -1;
        if (id !== -1) throw self.err("ValueError", line, `Timer doesn't exist. The Pico's MicroPython only has virtual timers: use Timer() or Timer(-1), not Timer(${id}).`);
        const obj = self.timerObject();
        if (kw.size) self.timerInit((obj as Val & { t: "obj" }).data.timer as TimerState, [], kw, line);
        return obj;
      },
    };
    this.classes.set("Timer", timerCls);

    const unsupported = (name: string, why: string): [string, Val] => [
      name,
      {
        t: "class",
        name,
        attrs: new Map(),
        make: function* (a, kw, line) {
          throw self.err("NotImplementedError", line, why);
        },
      },
    ];
    return this.mod("machine", [
      ["Pin", pinCls],
      ["PWM", pwmCls],
      ["ADC", adcCls],
      [
        "freq",
         
        this.builtin("freq", function* (a, kw, line) {
          self.argc("freq", a, 0, 1, line);
          if (a.length) self.note("freq", "machine.freq(…) changes the CPU speed on a real Pico. The simulator keeps time the same either way.");
          return int(CPU_HZ);
        }),
      ],
      [
        "reset",
        this.builtin("reset", function* (a, kw, line) {
          throw self.err("NotImplementedError", line, "machine.reset() restarts the Pico. In this lab, press Stop and then Run instead.");
        }),
      ],
      ["Timer", timerCls],
      unsupported("I2C", "I2C devices aren't simulated in this lab yet."),
      unsupported("SoftI2C", "I2C devices aren't simulated in this lab yet."),
      unsupported("SPI", "SPI devices aren't simulated in this lab yet."),
      unsupported("SoftSPI", "SPI devices aren't simulated in this lab yet."),
      unsupported("UART", "UART serial ports aren't simulated in this lab yet. print() goes to the console below."),
      unsupported("RTC", "The real-time clock isn't simulated in this lab."),
      unsupported("WDT", "The watchdog timer isn't simulated in this lab."),
    ]);
  }

  private pwmObject(g: number): Val {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this;
    const key = chanKey(g);
    const sl = slice(g);
    const ch = () => this.pwmChan.get(key)!;
    return {
      t: "obj",
      cls: "PWM",
      data: {
        gpio: g,
        repr: () => `<PWM slice=${sl} channel=${g & 1} invert=${ch().invert ? 1 : 0}>`,
        methods: {
           
          freq: function* (a: Val[], kw: Map<string, Val>, line: number) {
            self.argc("freq", a, 0, 1, line);
            if (!a.length) return int(Math.round(self.sliceFreq.get(sl) ?? CPU_HZ / 65536));
            self.setFreq(sl, a[0], line);
            self.syncPins();
            return NONE;
          },
           
          duty_u16: function* (a: Val[], kw: Map<string, Val>, line: number) {
            self.argc("duty_u16", a, 0, 1, line);
            const c = ch();
            if (!a.length) {
              if (c.kind === null || !self.sliceFreq.has(sl)) return int(0);
              return int(c.kind === "u16" ? Math.min(65535, c.duty) : Math.min(65535, Math.round((c.duty * self.sliceFreq.get(sl)! * 65535) / 1e9)));
            }
            self.setDuty(g, "u16", a[0], line);
            return NONE;
          },
           
          duty_ns: function* (a: Val[], kw: Map<string, Val>, line: number) {
            self.argc("duty_ns", a, 0, 1, line);
            const c = ch();
            if (!a.length) {
              const f = self.sliceFreq.get(sl);
              if (c.kind === null || !f) return int(0);
              return int(c.kind === "ns" ? c.duty : Math.round((Math.min(65535, c.duty) / 65535 / f) * 1e9));
            }
            self.setDuty(g, "ns", a[0], line);
            return NONE;
          },
           
          init: function* (a: Val[], kw: Map<string, Val>, line: number) {
            self.pwmInit(g, a[0] ?? kw.get("freq"), kw, line);
            self.syncPins();
            return NONE;
          },
           
          deinit: function* (a: Val[], kw: Map<string, Val>, line: number) {
            self.argc("deinit", a, 0, 0, line);
            // turns off the whole slice: both channels stop
            self.sliceFreq.delete(sl);
            self.syncPins();
            return NONE;
          },
        } satisfies Record<string, Native>,
      },
    };
  }
  private pwmInit(g: number, freq: Val | undefined, kw: Map<string, Val>, line: number) {
    if (freq && freq.t !== "none") this.setFreq(slice(g), freq, line);
    if (kw.has("duty_u16")) this.setDuty(g, "u16", kw.get("duty_u16")!, line, false);
    if (kw.has("duty_ns")) this.setDuty(g, "ns", kw.get("duty_ns")!, line, false);
    if (kw.has("invert")) this.pwmChan.get(chanKey(g))!.invert = truthy(kw.get("invert")!);
  }
  private setFreq(sl: number, v: Val, line: number) {
    const f = this.num(v, line, "PWM freq");
    if (f < 8) throw this.err("ValueError", line, "freq too small. The Pico's PWM goes down to about 8 Hz.");
    if (f > 62_500_000) throw this.err("ValueError", line, "freq too large. The Pico's PWM goes up to 62.5 MHz.");
    this.sliceFreq.set(sl, Math.trunc(f));
  }
  private setDuty(g: number, kind: "u16" | "ns", v: Val, line: number, sync = true) {
    const c = this.pwmChan.get(chanKey(g))!;
    let d = this.intArg(v, line, kind === "u16" ? "duty_u16()" : "duty_ns()");
    if (d < 0) d = 0;
    if (kind === "u16" && d > 65535)
      this.note(`duty:${line}`, `duty_u16(${d}) on line ${line} is more than 65535, the most it takes (always on). The Pico treats it as 65535.`);
    c.kind = kind;
    c.duty = d;
    if (!this.sliceFreq.has(slice(g)))
      this.note(`nofreq:GP${g}`, `PWM on GP${g} has a duty but no frequency yet, so the pin stays off. Set one first, like pwm.freq(1000).`);
    if (sync) this.syncPins();
  }
  private readAdc(channel: number, line: number): number {
    this.t += 2; // a conversion takes 96 ADC clock cycles at 48 MHz
    if (channel === 4) return picoAdc(0.706).u16; // 27 °C on the RP2040's sensor formula
    if (channel === 3) return picoAdc((5 - 0.3) / 3).u16; // VSYS / 3 on the Pico board
    const pin = `GP${26 + channel}`;
    const r = this.io.read(pin, this.pins);
    if (r.digital === "floating") {
      this.note(`afloat:${pin}`, `${pin} isn't connected to anything, so read_u16() gives random values (line ${line}).`);
      return Math.floor(this.rand() * 65536);
    }
    return r.analog ?? 0;
  }
}

const kWithCb = (kw: Map<string, Val>) => kw.has("callback") && kw.get("callback")!.t !== "none";
const slice = (g: number) => (g >> 1) & 7;
const chanKey = (g: number) => slice(g) * 2 + (g & 1);

const LIST_METHODS = ["append", "extend", "insert", "pop", "remove", "index", "count", "clear", "reverse", "sort", "copy"];
const DICT_METHODS = ["keys", "values", "items", "get", "pop", "popitem", "setdefault", "update", "clear", "copy"];
const STR_METHODS = ["format", "upper", "lower", "strip", "lstrip", "rstrip", "split", "join", "replace", "startswith", "endswith", "find", "count", "isdigit"];

function describe(v: Val): string {
  switch (v.t) {
    case "none":
      return "None";
    case "str":
      return `the text ${repr(v)}`;
    case "int":
    case "float":
      return `the number ${repr(v)}`;
    case "bool":
      return repr(v);
    case "func":
    case "builtin":
      return `the function ${v.name}`;
    case "method":
      return `the method ${v.name}`;
    case "module":
      return `the module ${v.name}`;
    case "class":
      return `the class ${v.name}`;
    case "obj":
      return `a ${v.cls} object`;
    case "dict":
      return "a dictionary";
    case "view":
      return `a dict_${v.kind} view`;
    default:
      return `a ${typeName(v)}`;
  }
}

/** Source-like text for an expression, for messages. */
function exprText(e: Expr): string {
  switch (e.k) {
    case "name":
      return e.name;
    case "attr":
      return `${exprText(e.obj)}.${e.name}`;
    case "call":
      return `${exprText(e.fn)}(…)`;
    case "index":
      return `${exprText(e.obj)}[…]`;
    default:
      return "this";
  }
}

export { PY_SUPPORTED };
