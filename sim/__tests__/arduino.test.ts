import { describe, expect, it } from "vitest";
import { compile, Sketch, wrap, type PinReading, type SketchIO } from "../arduino/interpreter";
import type { PinCtl } from "../uno";

function io(read: (pin: string, pins: Record<string, PinCtl>) => PinReading = () => ({ digital: "LOW", analog: 0 }), echo: SketchIO["echo"] = () => null): SketchIO {
  return { read, echo };
}
const run = (src: string, untilMs: number, i: SketchIO = io()) => {
  const s = new Sketch(src, i);
  // step in frames like the browser does
  for (let t = 16; t <= untilMs; t += 16) s.step(t * 1000, 100000);
  s.step(untilMs * 1000, 100000);
  return s;
};
const out = (src: string, ms = 50) => {
  const s = run(`void setup() { Serial.begin(9600); ${src} } void loop() {}`, ms);
  if (s.error) throw s.error;
  return s.serial;
};

describe("C++ numbers on the Uno", () => {
  it("wraps 16-bit int and 32-bit long", () => {
    expect(wrap("int", 60000)).toBe(-5536);
    expect(wrap("int", 32768)).toBe(-32768);
    expect(wrap("uint", -1)).toBe(65535);
    expect(wrap("long", 2147483648)).toBe(-2147483648);
    expect(wrap("byte", 300)).toBe(44);
  });
  it("overflows int math like the real board", () => {
    expect(out("int x = 1000 * 60; Serial.println(x); long y = 1000L * 60; Serial.println(y);")).toEqual(["-5536", "60000"]);
  });
  it("drops fractions in integer division and prints floats with 2 decimals", () => {
    expect(out("Serial.println(7 / 2); Serial.println(7.0 / 2); Serial.println(10 / 3.0, 3); Serial.println(-7 / 2);")).toEqual(["3", "3.50", "3.333", "-3"]);
  });
  it("converts float to int by cutting off the fraction", () => {
    expect(out("int a = 3.99; int b = -3.99; Serial.println(a); Serial.println(b);")).toEqual(["3", "-3"]);
  });
  it("map uses long integer maths, like Arduino", () => {
    expect(out("Serial.println(map(512, 0, 1023, 0, 255)); Serial.println(map(1023, 0, 1023, 0, 255)); Serial.println(constrain(300, 0, 255));")).toEqual(["127", "255", "255"]);
  });
  it("prints HEX, BIN, chars and bools", () => {
    expect(out(`Serial.println(255, HEX); Serial.println(5, BIN); char c = 'A'; Serial.println(c); bool b = true; Serial.println(b); Serial.print("x="); Serial.println(-1, HEX);`)).toEqual([
      "FF",
      "101",
      "A",
      "1",
      "x=FFFFFFFF",
    ]);
  });
});

describe("sketch structure", () => {
  it("runs globals, functions and #define", () => {
    const s = run(
      `#define LIMIT 21
       int pins[] = {9, 10, 11};
       int twice(int x) { return x * 2; }
       void setup() {
         Serial.begin(9600);
         int total = 0;
         for (int i = 0; i < 3; i++) total += pins[i];
         Serial.println(total);
         Serial.println(twice(LIMIT));
         int k = 0;
         while (true) { k++; if (k > 4) break; }
         Serial.println(k);
       }
       void loop() {}`,
      20,
    );
    expect(s.error).toBeNull();
    expect(s.serial).toEqual(["30", "42", "5"]);
  });
});

describe("pins", () => {
  it("blinks D13 in real time", () => {
    const src = `void setup() { pinMode(13, OUTPUT); } void loop() { digitalWrite(13, HIGH); delay(1000); digitalWrite(13, LOW); delay(1000); }`;
    expect(run(src, 500).pins.D13).toEqual({ mode: "output", high: true });
    expect(run(src, 1500).pins.D13).toEqual({ mode: "output", high: false });
    expect(run(src, 2500).pins.D13).toEqual({ mode: "output", high: true });
  });
  it("digitalWrite HIGH on an INPUT pin only turns on the pull-up, with a hint", () => {
    const s = run(`void setup() { digitalWrite(13, HIGH); } void loop() {}`, 10);
    expect(s.pins.D13).toEqual({ mode: "pullup" });
    expect(s.notes[0]).toMatch(/pinMode\(13, OUTPUT\)/);
  });
  it("analogWrite makes PWM on ~ pins and plain on/off elsewhere", () => {
    const s = run(`void setup() { analogWrite(9, 64); analogWrite(13, 100); analogWrite(6, 255); } void loop() {}`, 10);
    expect(s.pins.D9).toEqual({ mode: "pwm", duty: 64 / 255 });
    expect(s.pins.D13).toEqual({ mode: "output", high: false });
    expect(s.pins.D6).toEqual({ mode: "output", high: true });
    expect(s.notes.join(" ")).toMatch(/D13 can't do PWM/);
  });
  it("reads digital and analog values from the circuit", () => {
    const reader = io((pin) => (pin === "D2" ? { digital: "HIGH" } : { digital: "between", analog: 512 }));
    const s = run(`void setup() { Serial.begin(9600); pinMode(2, INPUT); Serial.println(digitalRead(2)); Serial.println(analogRead(A0)); Serial.println(analogRead(0)); } void loop() {}`, 10, reader);
    expect(s.serial).toEqual(["1", "512", "512"]);
  });
  it("drives a servo like the Servo library", () => {
    const s = run(`#include <Servo.h>
      Servo arm;
      void setup() { Serial.begin(9600); arm.attach(9); arm.write(90); Serial.println(arm.read()); } void loop() {}`, 10);
    expect(s.error).toBeNull();
    expect(s.pins.D9?.mode).toBe("servo");
    expect((s.pins.D9 as { angle: number }).angle).toBeCloseTo(90, 0);
    expect(s.serial).toEqual(["90"]);
  });
  it("refuses analogWrite on pin 9 or 10 while a servo is attached", () => {
    const s = run(`#include <Servo.h>
      Servo arm;
      void setup() { arm.attach(3); analogWrite(10, 100); } void loop() {}`, 10);
    expect(s.error?.message).toMatch(/pins 9 and 10/);
  });
  it("measures an ultrasonic echo with pulseIn after a trigger pulse", () => {
    const sensor = io(undefined, (pin) => (pin === "D8" ? { trig: "D7", micros: 1458 } : null));
    const s = run(
      `void setup() { Serial.begin(9600); pinMode(7, OUTPUT); pinMode(8, INPUT); }
       void loop() {
         digitalWrite(7, LOW); delayMicroseconds(2);
         digitalWrite(7, HIGH); delayMicroseconds(10);
         digitalWrite(7, LOW);
         long d = pulseIn(8, HIGH);
         float cm = d * 0.0343 / 2;
         Serial.println(cm);
         delay(100);
       }`,
      150,
      sensor,
    );
    expect(s.error).toBeNull();
    expect(s.serial[0]).toBe("25.00");
  });
  it("pulseIn without a trigger waits for the timeout and returns 0", () => {
    const sensor = io(undefined, () => ({ trig: "D7", micros: 1458 }));
    const s = run(`void setup() { Serial.begin(9600); Serial.println(pulseIn(8, HIGH)); } void loop() {}`, 1100, sensor);
    expect(s.serial).toEqual(["0"]);
    expect(s.t).toBeGreaterThanOrEqual(1_000_000);
  });
});

describe("timing", () => {
  it("an empty loop never hangs the page", () => {
    const s = new Sketch(`void setup() {} void loop() { while (true) { } }`, io());
    const t0 = performance.now();
    s.step(16_000, 12000);
    expect(performance.now() - t0).toBeLessThan(500);
    expect(s.error).toBeNull();
  });
  it("Serial output is limited by the baud rate", () => {
    const s = run(`void setup() { Serial.begin(9600); } void loop() { Serial.println("hello"); }`, 1000);
    // 7 characters per line at 960 characters per second, plus the 64-byte buffer
    expect(s.serial.length).toBeGreaterThan(130);
    expect(s.serial.length).toBeLessThan(150);
  });
  it("millis follows virtual time", () => {
    const s = run(`void setup() { Serial.begin(9600); delay(250); Serial.println(millis()); } void loop() {}`, 300);
    expect(Number(s.serial[0])).toBeGreaterThanOrEqual(250);
    expect(Number(s.serial[0])).toBeLessThan(252);
  });
  it("Serial without begin prints nothing and explains why", () => {
    const s = run(`void setup() { Serial.println(1); } void loop() {}`, 10);
    expect(s.serial).toEqual([]);
    expect(s.notes[0]).toMatch(/Serial.begin/);
  });
});

describe("friendly errors", () => {
  const err = (src: string) => compile(src);
  it("missing semicolon points at the line", () => {
    const e = err(`void setup() {\n  pinMode(13, OUTPUT)\n}\nvoid loop() {}`);
    expect(e?.line).toBe(2);
    expect(e?.message).toMatch(/Missing ;/);
  });
  it("suggests the right name for a typo", () => {
    const e = err(`int ledPin = 13;\nvoid setup() { pinMode(ledpin, OUTPUT); }\nvoid loop() {}`);
    expect(e?.message).toMatch(/did you mean ledPin/);
    expect(err(`void setup() { digitalwrite(13, HIGH); } void loop() {}`)?.message).toMatch(/Did you mean digitalWrite/);
  });
  it("names unsupported functions and lists what works", () => {
    const e = err(`void setup() { tone(8, 440); } void loop() {}`);
    expect(e?.message).toMatch(/tone\(\) isn't supported/);
    expect(e?.message).toMatch(/digitalWrite/);
  });
  it("needs setup and loop", () => {
    expect(err(`void setup() {}`)?.message).toMatch(/loop\(\)/);
  });
  it("catches const changes, text joined with +, and wrong argument counts", () => {
    expect(err(`const int a = 1; void setup() { a = 2; } void loop() {}`)?.message).toMatch(/const/);
    expect(err(`void setup() { Serial.println("cm: " + 5); } void loop() {}`)?.message).toMatch(/doesn't join text/);
    expect(err(`void setup() { pinMode(13); } void loop() {}`)?.message).toMatch(/takes 2 values/);
  });
  it("needs #include <Servo.h> for servos", () => {
    expect(err(`Servo s; void setup() {} void loop() {}`)?.message).toMatch(/#include <Servo.h>/);
  });
  it("stops at an array index outside the array", () => {
    const s = run(`int a[3]; void setup() { a[3] = 1; } void loop() {}`, 10);
    expect(s.error?.message).toMatch(/outside the array/);
  });
  it("stops on pins the Uno doesn't have", () => {
    const s = run(`void setup() { pinMode(20, OUTPUT); } void loop() {}`, 10);
    expect(s.error?.message).toMatch(/no pin 20/);
  });
});
