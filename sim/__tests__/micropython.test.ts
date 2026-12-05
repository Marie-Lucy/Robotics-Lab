import { describe, expect, it } from "vitest";
import type { PinReading, SketchIO } from "../arduino/interpreter";
import { PyProgram } from "../micropython/interpreter";
import { floatRepr } from "../micropython/values";
import { picoController } from "../pico";
import { simulate, type Wire } from "../simulate";
import type { PlacedPart } from "../parts";
import type { PinCtl } from "../uno";

function io(read: (pin: string, pins: Record<string, PinCtl>) => PinReading = () => ({ digital: "LOW", analog: 0 })): SketchIO {
  return { read, echo: () => null };
}
/** Run a program for `ms` of virtual time. */
function run(src: string, ms = 5000, read?: (pin: string, pins: Record<string, PinCtl>) => PinReading) {
  const p = new PyProgram(src, io(read));
  p.step(ms * 1000, 2_000_000);
  return p;
}
const errorOf = (src: string, ms = 5000) => {
  try {
    const p = run(src, ms);
    return p.error ? `${p.error.line}: ${p.error.message}` : null;
  } catch (e) {
    const err = e as { line: number; message: string };
    return `${err.line}: ${err.message}`;
  }
};

describe("MicroPython: language", () => {
  it("prints numbers the way MicroPython on a Pico does", () => {
    const p = run(`print(1, 2.0, 10/2, 7//2, -7//2, -7 % 3, 7 % -3, 2**10, 2**-1)
print(0.1, 1/3, 1e20, 0.0001, 0.00001, 100.0)
print(True + 1, None, [1, 'a', (2,)], (1,), "x")`);
    expect(p.error).toBeNull();
    expect(p.serial).toEqual(["1 2.0 5.0 3 -4 2 -2 1024 0.5", "0.1 0.33333334 1e+20 0.0001 1e-05 100.0", "2 None [1, 'a', (2,)] (1,) x"]);
  });

  it("uses single-precision floats", () => {
    expect(floatRepr(Math.fround(0.1))).toBe("0.1");
    expect(floatRepr(Math.fround(1 / 3))).toBe("0.33333334");
    const p = run(`print(0.1 + 0.2)\nprint(3.3 * 32768 / 65535)`);
    expect(p.serial[0]).toBe(floatRepr(Math.fround(Math.fround(0.1) + Math.fround(0.2))));
    expect(p.serial[1]).toBe(floatRepr(Math.fround(Math.fround(Math.fround(3.3) * 32768) / 65535)));
  });

  it("formats text with f-strings, format() and %", () => {
    const p = run(`v = 1.23456
n = 42
print(f"Voltage: {v:.2f} V, n={n:5d}|{n:<4}|{n:04}")
print("{} and {:.1f}".format(n, v))
print("%d%% at %.3f" % (n, v))
print("Value: " + str(n))`);
    expect(p.error).toBeNull();
    expect(p.serial).toEqual(["Voltage: 1.23 V, n=   42|42  |0042", "42 and 1.2", "42% at 1.235", "Value: 42"]);
  });

  it("runs functions, loops, lists and comprehensions", () => {
    const p = run(`count = 0
def bump(by=1):
    global count
    count += by
    return count

for i in range(3):
    bump()
bump(by=10)
squares = [x * x for x in range(5) if x % 2 == 0]
total = 0
for k, s in enumerate(squares):
    total += k * s
while True:
    total -= 1
    if total < 30:
        break
else:
    print("never")
print(count, squares, total, len(squares), max(squares), sum(squares))
fact = lambda n: 1 if n <= 1 else n * fact(n - 1)
print(fact(5), round(2.5), round(3.5), round(2.675, 2) < 2.68)`);
    expect(p.error).toBeNull();
    expect(p.serial).toEqual(["13 [0, 4, 16] 29 3 16 20", "120 2 4 True"]);
  });

  it("catches exceptions with try / except", () => {
    const p = run(`try:
    x = 1 / 0
except ZeroDivisionError as e:
    print("caught", e)
finally:
    print("done")
try:
    [1, 2][5]
except (ValueError, IndexError):
    print("index")
try:
    raise ValueError("bad value")
except Exception as e:
    print(repr(e))`);
    expect(p.error).toBeNull();
    expect(p.serial).toEqual(["caught divide by zero. A number can't be divided by 0.", "done", "index", "ValueError('bad value')"]);
  });

  it("runs once, top to bottom, then stops", () => {
    const p = run(`print("hi")`);
    expect(p.done).toBe(true);
    expect(p.step(1e9)).toBe("done");
  });
});

describe("MicroPython: friendly errors", () => {
  it("names the line and suggests a fix", () => {
    expect(errorOf(`from machine import Pin\nled = Pin(25, Pin.OUT)\nld.on()`)).toMatch(/^3: NameError: name 'ld' isn't defined\. Did you mean led\?/);
    expect(errorOf(`led = Pin(25, Pin.OUT)`)).toMatch(/^1: NameError.*from machine import Pin/);
    expect(errorOf(`while true:\n    pass`)).toMatch(/capital letter: True/);
    expect(errorOf(`x = 5\nprint("x = " + x)`)).toMatch(/^2: TypeError: can't add text and a number.*str\(/);
    expect(errorOf(`import time\ntime.sleep_ms(0.5)`)).toMatch(/^2: TypeError: .*whole number/);
  });

  it("explains syntax and indentation mistakes", () => {
    expect(errorOf(`if 1 == 1\n    print(1)`)).toMatch(/^1: SyntaxError: missing : at the end of the if line/);
    expect(errorOf(`x = 1\nif x = 1:\n    pass`)).toMatch(/^2: SyntaxError: use == to compare/);
    expect(errorOf(`x = 1\n    y = 2`)).toMatch(/^2: IndentationError: unexpected indent/);
    expect(errorOf(`for i in range(3):\nprint(i)`)).toMatch(/^2: IndentationError: expected an indented block after the for on line 1/);
    expect(errorOf(`if True:\n        a = 1\n    b = 2`)).toMatch(/^3: IndentationError: this line's indent doesn't match/);
    expect(errorOf(`print "hello"`)).toMatch(/print needs brackets/);
    expect(errorOf(`x = 1\nif x == 1:\n    pass\nelse if x == 2:\n    pass`)).toMatch(/elif/);
    expect(errorOf(`print((1 + 2)`)).toMatch(/never closed/);
  });

  it("explains Pico-specific mistakes", () => {
    expect(errorOf(`from machine import ADC\nADC(15)`)).toMatch(/^2: ValueError: Pin doesn't have ADC capabilities.*GP26/);
    expect(errorOf(`from machine import Pin\nPin(30, Pin.OUT)`)).toMatch(/invalid pin 30/);
    expect(errorOf(`from machine import Pin\nled = Pin(25, Pin.OUT)\nled.value = 1`)).toMatch(/led\.value\(1\)/);
    expect(errorOf(`from machine import Pin\nPin.out`)).toMatch(/Did you mean OUT\?/);
    expect(errorOf(`import neopixel`)).toMatch(/ImportError: no module named 'neopixel'/);
    const p = run(`import time\ntime.sleep(500)`, 10);
    expect(p.notes.join(" ")).toMatch(/sleep_ms\(500\)/);
  });
});

describe("MicroPython: machine and time", () => {
  it("runs typical Pico tutorial programs", () => {
    const programs = [
      `from machine import Pin, PWM, ADC
from time import sleep
pot = ADC(26)
led = PWM(Pin(15))
led.freq(1000)
while True:
    led.duty_u16(pot.read_u16())
    sleep(0.01)`,
      `import machine
import utime
button = machine.Pin(14, machine.Pin.IN, machine.Pin.PULL_DOWN)
led = machine.Pin(15, machine.Pin.OUT)
while True:
    if button.value() == 1:
        led.value(1)
        utime.sleep(1)
    led.value(0)`,
      `from machine import Pin, PWM
import time
pwm = PWM(Pin(15))
pwm.freq(1000)
try:
    while True:
        for duty in range(0, 65536, 1024):
            pwm.duty_u16(duty)
            time.sleep_ms(5)
        for duty in range(65535, -1, -1024):
            pwm.duty_u16(duty)
            time.sleep_ms(5)
except KeyboardInterrupt:
    pwm.deinit()`,
      `from machine import ADC
sensor = ADC(4)
reading = sensor.read_u16() * 3.3 / 65535
temperature = 27 - (reading - 0.706) / 0.001721
print("Temperature: {:.1f} C".format(temperature))`,
    ];
    for (const src of programs) {
      const p = run(src, 3000, () => ({ digital: "HIGH", analog: 40000 }));
      expect(p.error, src).toBeNull();
    }
    expect(run(programs[3]).serial).toEqual(["Temperature: 27.0 C"]);
  });

  it("blinks the on-board LED in real time", () => {
    const src = `from machine import Pin
import time
led = Pin("LED", Pin.OUT)
while True:
    led.toggle()
    time.sleep(0.5)`;
    const p = new PyProgram(src, io());
    p.step(100_000);
    expect(p.pins.GP25).toEqual({ mode: "output", high: true });
    p.step(600_000);
    expect(p.pins.GP25).toEqual({ mode: "output", high: false });
    p.step(1_100_000);
    expect(p.pins.GP25).toEqual({ mode: "output", high: true });
  });

  it("sets pulls the way the rp2 port does", () => {
    const p = run(`from machine import Pin
a = Pin(14, Pin.IN, Pin.PULL_UP)
b = Pin(15, Pin.IN, Pin.PULL_DOWN)
c = Pin(16, Pin.IN, Pin.PULL_UP)
c.init(Pin.IN)
d = Pin(17, Pin.OUT, value=1)
print(a.value(), b.value())`, 5000, (pin) => ({ digital: pin === "GP14" ? "HIGH" : "LOW" }));
    expect(p.pins.GP14).toEqual({ mode: "pullup" });
    expect(p.pins.GP15).toEqual({ mode: "pulldown" });
    expect(p.pins.GP16).toEqual({ mode: "input" }); // init without a pull clears it
    expect(p.pins.GP17).toEqual({ mode: "output", high: true });
    expect(p.serial).toEqual(["1 0"]);
  });

  it("makes PWM only once it has a frequency and a duty", () => {
    const p = run(`from machine import Pin, PWM
fade = PWM(Pin(15))
fade.duty_u16(32768)`);
    expect(p.pins.GP15).toEqual({ mode: "output", high: false });
    expect(p.notes.join(" ")).toMatch(/no frequency/);
    const q = run(`from machine import Pin, PWM
fade = PWM(Pin(15), freq=1000, duty_u16=16384)
print(fade.freq(), fade.duty_u16())`);
    expect(q.pins.GP15.mode).toBe("pwm");
    expect((q.pins.GP15 as { duty: number }).duty).toBeCloseTo(16384 / 65535, 6);
    expect(q.serial).toEqual(["1000 16384"]);
    expect(errorOf(`from machine import Pin, PWM\nPWM(Pin(15), freq=2)`)).toMatch(/freq too small/);
  });

  it("turns 50 Hz pulses into a servo angle", () => {
    const p = run(`from machine import Pin, PWM
s = PWM(Pin(16))
s.freq(50)
s.duty_ns(1_472_000)`);
    const c = p.pins.GP16 as { mode: string; angle: number; duty: number };
    expect(c.mode).toBe("servo");
    expect(c.angle).toBeCloseTo(90, 0);
    expect(c.duty).toBeCloseTo(1.472 / 20, 6);
  });

  it("reads the ADC as read_u16", () => {
    const p = run(`from machine import ADC, Pin
pot = ADC(Pin(26))
light = ADC(1)
print(pot.read_u16(), light.read_u16())`, 5000, (pin) => ({ digital: "between", analog: pin === "GP26" ? 32768 : 1000 }));
    expect(p.serial).toEqual(["32768 1000"]);
    expect(p.pins.GP26).toEqual({ mode: "input" });
  });

  it("keeps time with ticks_ms and ticks_diff", () => {
    const p = run(`import time
start = time.ticks_ms()
time.sleep_ms(250)
time.sleep_us(500)
print(time.ticks_diff(time.ticks_ms(), start), time.ticks_diff(5, 2**30 - 5))`, 1000);
    expect(p.serial[0]).toMatch(/^250 10$/);
  });

  it("drives a real LED circuit on the simulated Pico", () => {
    const pico = picoController(6);
    let n = 0;
    const part = (type: PlacedPart["type"], c: number, r: number, props: PlacedPart["props"], rot: PlacedPart["rot"] = 0): PlacedPart => ({ id: `p${n++}`, type, c, r, rot, props });
    const wire = (a: string, b: string): Wire => ({ id: `w${n++}`, a, b, color: "red" });
    // GP16 (row c, column 25) → LED a26/a27 → 220 Ω → GND rail; GND pin 23 → rail
    const led = part("led", 26, 5, { color: "red" });
    const parts = [led, part("resistor", 27, 3, { ohms: 220 }, 1)];
    const wires = [wire("b25", "b26"), wire("a23", "T-1")];
    const sim = (pins: Record<string, PinCtl>) => simulate({ parts, wires, pins, powered: true, pressed: [], controller: pico });
    const p = new PyProgram(
      `from machine import Pin\nimport time\nled = Pin(16, Pin.OUT)\nled.on()\nprint(led.value())`,
      { read: (pin, pins) => sim(pins).pins[pin], echo: () => null },
    );
    p.step(1000);
    expect(p.serial).toEqual(["1"]);
    expect(sim(p.pins).parts[led.id].current).toBeGreaterThan(0.003);
  });
});

describe("MicroPython: dictionaries", () => {
  it("keeps keys in MicroPython's hash-table order, not insertion order", () => {
    // py/map.c: a literal starts with one slot per item; str hashes are djb2 & 0xff on rp2
    const p = run(`d = {'a': 1, 'b': 2, 'c': 3}
print(d)
print({1: 'one', 2: 'two', 10: 'ten'})
e = {}
for k in ['x', 'y', 'z']:
    e[k] = len(k)
print(e, list(e), list(e.values()))
x = {True: 'a'}
x[1] = 'b'
print(x, {}, dict())`);
    expect(p.error).toBeNull();
    expect(p.serial).toEqual([
      "{'c': 3, 'a': 1, 'b': 2}",
      "{10: 'ten', 1: 'one', 2: 'two'}",
      "{'y': 1, 'x': 1, 'z': 1} ['y', 'x', 'z'] [1, 1, 1]",
      "{True: 'b'} {} {}",
    ]);
  });

  it("reads, changes and loops through a dictionary", () => {
    const p = run(`pins = {'red': 15, 'green': 14}
pins['blue'] = 13
pins['red'] = 16
print(len(pins), pins['red'], 'blue' in pins, 'pink' not in pins, pins.get('pink'), pins.get('pink', 0))
del pins['green']
total = 0
for name in pins:
    total += pins[name]
for name, gp in pins.items():
    print(name, gp)
print(total, sorted(pins.keys()), sorted(pins.values()), bool({}), bool(pins))
print(pins.pop('blue'), pins.pop('blue', None), pins.setdefault('x', 7), pins.setdefault('x', 8), len(pins.keys()))
c = pins.copy()
c.update({'y': 1}, z=2)
print(c == pins, sorted(c.items()), isinstance(c, dict), c)
print(sorted((pins | {'q': 0}).keys()), pins.popitem() in [('red', 16), ('x', 7)], len(pins))
pins.clear()
print(pins, dict([('a', 1), ['b', 2]]) == {'b': 2, 'a': 1})`);
    expect(p.error).toBeNull();
    expect(p.serial).toEqual([
      "3 16 True True None 0",
      ...p.serial.slice(1, 3),
      "29 ['blue', 'red'] [13, 16] False True",
      "13 None 7 7 2",
      expect.stringMatching(/^False \[\('red', 16\), \('x', 7\), \('y', 1\), \('z', 2\)\] True \{/),
      "['q', 'red', 'x'] True 1",
      "{} True",
    ]);
    expect([...p.serial.slice(1, 3)].sort()).toEqual(["blue 13", "red 16"]);
  });

  it("explains dictionary mistakes", () => {
    expect(errorOf(`d = {'a': 1}\nprint(d['b'])`)).toMatch(/^2: KeyError: 'b' isn't a key in this dictionary.*\.get\(key\)/);
    expect(errorOf(`d = {}\ndel d[3]`)).toMatch(/^2: KeyError: 3 isn't a key/);
    expect(errorOf(`d = {}\nd[[1, 2]] = 3`)).toMatch(/^2: TypeError: unsupported type for __hash__: 'list'.*tuple/);
    expect(errorOf(`s = {1, 2, 3}`)).toMatch(/sets .* aren't supported/);
    expect(errorOf(`d = {k: 1 for k in 'ab'}`)).toMatch(/dictionary comprehensions/);
    expect(errorOf(`d = {'a': 1`)).toMatch(/never closed/);
    expect(errorOf(`d = {}\nd.popitem()`)).toMatch(/KeyError: popitem\(\): dictionary is empty/);
    expect(errorOf(`dict([(1, 2, 3)])`)).toMatch(/ValueError: dict update sequence has wrong length/);
    expect(errorOf(`d = {}\nd.add(1)`)).toMatch(/'dict' object has no attribute 'add'/);
    const p = run(`d = {'a': 1}
try:
    d['zz']
except KeyError:
    print('missing')`);
    expect(p.serial).toEqual(["missing"]);
  });
});

describe("MicroPython: machine.Timer", () => {
  it("calls a periodic callback on time, and stops on deinit()", () => {
    const p = run(`from machine import Timer
import time
n = 0
def tick(t):
    global n
    n += 1
tim = Timer(period=100, mode=Timer.PERIODIC, callback=tick)
print(tim)
time.sleep_ms(1050)
print(n)
tim.deinit()
time.sleep(1)
print(n)`);
    expect(p.error).toBeNull();
    expect(p.serial).toEqual(["Timer(mode=PERIODIC, tick_hz=1000000, period=100000)", "10", "10"]);
    expect(p.done).toBe(true);
  });

  it("keeps blinking after the program ends, like the REPL on a Pico", () => {
    const src = `from machine import Pin, Timer
led = Pin("LED", Pin.OUT)
tim = Timer()
tim.init(freq=2.5, mode=Timer.PERIODIC, callback=lambda t: led.toggle())`;
    const p = new PyProgram(src, io());
    expect(p.step(100_000)).toBe("running");
    expect(p.pins.GP25).toEqual({ mode: "output", high: false });
    p.step(450_000);
    expect(p.pins.GP25).toEqual({ mode: "output", high: true });
    p.step(850_000);
    expect(p.pins.GP25).toEqual({ mode: "output", high: false });
    expect(p.step(10_000_000)).toBe("running");
    expect(p.done).toBe(false);
    expect(p.notes.join(" ")).toMatch(/keep running/);
  });

  it("fires a one-shot timer once, and runs a busy main loop around it", () => {
    const p = run(`from machine import Timer
hits = []
Timer(mode=Timer.ONE_SHOT, period=20, callback=lambda t: hits.append(t))
i = 0
while i < 5000:
    i += 1
print(len(hits), hits[0])`);
    expect(p.error).toBeNull();
    expect(p.serial).toEqual(["1 Timer(mode=ONE_SHOT, tick_hz=1000000, period=20000)"]);
  });

  it("prints an error in a callback and carries on, as MicroPython's scheduler does", () => {
    const p = run(`from machine import Timer
import time
def bad(t):
    print(undefined_name)
Timer(mode=Timer.ONE_SHOT, period=10, callback=bad)
time.sleep_ms(50)
print("still running")`);
    expect(p.error).toBeNull();
    expect(p.serial).toEqual(["Traceback (most recent call last):", '  File "main.py", line 4, in bad', expect.stringMatching(/^NameError: name 'undefined_name' isn't defined/), "still running"]);
  });

  it("checks its settings the way the rp2 port does", () => {
    expect(errorOf(`from machine import Timer\nTimer(0)`)).toMatch(/ValueError: Timer doesn't exist.*Timer\(-1\)/);
    expect(errorOf(`from machine import Timer\nt = Timer()\nt.init(100)`)).toMatch(/given by name/);
    expect(errorOf(`from machine import Timer\nt = Timer()\nt.init(period=0.5)`)).toMatch(/needs a whole number/);
    expect(errorOf(`from machine import Timer\nt = Timer(period=10, callbak=print)`)).toMatch(/doesn't take callbak=/);
  });
});

describe("MicroPython: Pin.irq", () => {
  it("calls the handler on each falling edge of a button", () => {
    let pressed = false;
    const src = `from machine import Pin
import time
count = 0
def pressed_cb(pin):
    global count
    count += 1
    print("press", count, pin, pin.irq().flags() == Pin.IRQ_FALLING)
button = Pin(14, Pin.IN, Pin.PULL_UP)
button.irq(trigger=Pin.IRQ_FALLING, handler=pressed_cb)
while True:
    time.sleep_ms(100)`;
    const p = new PyProgram(src, io((pin) => ({ digital: pin === "GP14" && pressed ? "LOW" : "HIGH" })));
    p.step(50_000);
    expect(p.serial).toEqual([]);
    pressed = true;
    p.step(100_000);
    expect(p.serial).toEqual(["press 1 Pin(GPIO14, mode=IN, pull=PULL_UP) True"]);
    pressed = false;
    p.step(200_000);
    pressed = true;
    p.step(300_000);
    p.step(400_000);
    expect(p.serial).toHaveLength(2);
    expect(p.error).toBeNull();
  });

  it("sees edges from an output wired to the pin, and can be switched off", () => {
    const p = run(`from machine import Pin
import time
edges = []
out = Pin(15, Pin.OUT, value=0)
sense = Pin(14, Pin.IN)
irq = sense.irq(lambda p: edges.append(p.irq().flags()))
print(irq.trigger() == Pin.IRQ_FALLING | Pin.IRQ_RISING)
out.on()
out.off()
time.sleep_ms(5)
sense.irq(None)
out.on()
time.sleep_ms(5)
print(edges)`, 1000, (pin, pins) => ({ digital: pin === "GP14" && (pins.GP15 as { high?: boolean })?.high ? "HIGH" : "LOW" }));
    expect(p.error).toBeNull();
    expect(p.serial).toEqual(["True", "[8, 4]"]);
  });

  it("explains interrupt mistakes", () => {
    expect(errorOf(`from machine import Pin\nPin(14).irq(handler=print, trigger=1)`)).toMatch(/level interrupts aren't simulated/);
    const p = run(`from machine import Pin\nPin(14).irq(handler=5, trigger=Pin.IRQ_RISING)`, 10);
    expect(p.notes.join(" ")).toMatch(/without brackets/);
  });
});
