import { SketchError } from "../arduino/errors";

/**
 * A Python exception: a type name like "NameError" and a message. It can be
 * caught with try/except while the program runs; uncaught, it becomes a
 * SketchError shown as "NameError: …" on its line, like a real traceback's last line.
 */
export class PyError extends Error {
  type: string;
  line: number;
  constructor(type: string, line: number, message: string) {
    super(message);
    this.type = type;
    this.line = line;
  }
  toSketchError() {
    return new SketchError(this.line, `${this.type}: ${this.message}`);
  }
}

/** Exception classes a program can name in except / raise, and their parents. */
export const EXC_PARENT: Record<string, string | null> = {
  BaseException: null,
  Exception: "BaseException",
  KeyboardInterrupt: "BaseException",
  SystemExit: "BaseException",
  ArithmeticError: "Exception",
  ZeroDivisionError: "ArithmeticError",
  OverflowError: "ArithmeticError",
  AssertionError: "Exception",
  AttributeError: "Exception",
  ImportError: "Exception",
  LookupError: "Exception",
  IndexError: "LookupError",
  KeyError: "LookupError",
  NameError: "Exception",
  OSError: "Exception",
  RuntimeError: "Exception",
  NotImplementedError: "RuntimeError",
  StopIteration: "Exception",
  TypeError: "Exception",
  ValueError: "Exception",
  SyntaxError: "Exception",
  IndentationError: "SyntaxError",
  TabError: "IndentationError",
};

export function excMatches(type: string, want: string): boolean {
  for (let t: string | null | undefined = type; t; t = EXC_PARENT[t]) if (t === want) return true;
  return false;
}

export const PY_SUPPORTED =
  "machine.Pin (IN, OUT, PULL_UP, PULL_DOWN, value, on, off, toggle, irq), machine.Timer (PERIODIC, ONE_SHOT, init, deinit), machine.PWM (freq, duty_u16, duty_ns, deinit), machine.ADC (read_u16), time (sleep, sleep_ms, sleep_us, ticks_ms, ticks_us, ticks_diff, ticks_add), math, random, dictionaries, and print";
