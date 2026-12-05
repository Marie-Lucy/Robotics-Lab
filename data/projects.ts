/**
 * The guided projects. Each one has a target circuit (exact holes, so the
 * ghost preview can show where things go), the steps to build it, a real
 * program (an Arduino sketch for the Uno, MicroPython for the Pico), and
 * "watch" checks that tick off when the circuit behaves.
 *
 * Grid rows: a=5 … e=1 (top half), f=−2 … j=−6 (bottom half).
 * Rails: T+ / T− along the top, B− / B+ along the bottom.
 *
 * Pico projects: the Pico sits in columns 1–20 (sim/bench.ts). Bottom pins 1–20
 * are in row h, column = pin number; top pins 21–40 are in row c, column = 41 − pin.
 * So column 20 of rows i/j reaches pin 20 (GP15), column 18 of rows i/j or
 * a/b reaches a GND pin (18 or 23), column 10 of rows a/b reaches GP26 (pin 31),
 * column 5 reaches 3V3 (pin 36) and column 8 AGND (pin 33).
 */
import type { BuildItem } from "@/sim/projectCheck";
import type { PlacedPart } from "@/sim/parts";
import type { SimResult, Wire } from "@/sim/simulate";

export type WatchCtx = { sim: SimResult; parts: PlacedPart[]; pressed: string[]; serial: string[] };
export type WatchMem = Record<string, number>;

export type ProjectStep =
  | { kind: "build"; item: BuildItem; title: string; detail: string }
  | { kind: "run"; title: string; detail: string }
  | { kind: "watch"; title: string; detail: string; watch: (c: WatchCtx, mem: WatchMem) => boolean };

export type Project = {
  id: string;
  title: string;
  blurb: string;
  minutes: number;
  partsList: string[];
  learn: string[];
  intro: string;
  steps: ProjectStep[];
  /** The program: C++ for the Uno, MicroPython for the Pico. */
  sketch: string;
  /** The board it runs on (default: the Arduino Uno). */
  board?: "pico";
  tryThis: string[];
  /** Show the latest value printed to the Serial Monitor in big type. */
  readout?: { label: string; pattern: RegExp; unit: string };
  done: string;
};

const P = (id: string, type: PlacedPart["type"], c: number, r: number, props: PlacedPart["props"] = {}, rot: PlacedPart["rot"] = 0): BuildItem => ({
  kind: "part",
  part: { id, type, c, r, rot, props },
});
const W = (id: string, a: string, b: string, color: string): BuildItem => ({ kind: "wire", wire: { id, a, b, color } });
const build = (item: BuildItem, title: string, detail: string): ProjectStep => ({ kind: "build", item, title, detail });
const RUN: ProjectStep = {
  kind: "run",
  title: "Press Run",
  detail: "Open the Code tab and press Run. This is like uploading to a real Uno: the board restarts and runs setup() once, then loop() over and over.",
};

const RUN_PY: ProjectStep = {
  kind: "run",
  title: "Press Run",
  detail:
    "Open the Code tab and press Run. This is like saving main.py to a real Pico: it restarts and runs the program from the top, line by line. The while True: loop keeps it going.",
};

// --- helpers for the watch checks (they look at any part of the right type)
const ofType = (c: WatchCtx, type: PlacedPart["type"]) => c.parts.filter((p) => p.type === type);
const ledLevel = (c: WatchCtx) => Math.max(0, ...ofType(c, "led").map((p) => c.sim.parts[p.id]?.brightness ?? 0));
/** Pico LEDs get about 3–4 mA through 220 Ω at 3.3 V, so "lit" is a lower bar than on the Uno. */
const PICO_LIT = 0.06;
const pinHigh = (c: WatchCtx, pin: string) => (c.sim.pins[pin]?.voltage ?? 0) > 1.65;
const lastNumber = (lines: string[], re: RegExp) => {
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = lines[i].match(re);
    if (m) return Number(m[1]);
  }
  return null;
};

export const PROJECTS: Project[] = [
  {
    id: "blink",
    title: "Blink an LED",
    blurb: "The “hello world” of electronics: switch an LED on and off from code.",
    minutes: 5,
    partsList: ["Red LED", "220 Ω resistor", "2 jumper wires"],
    learn: ["What an OUTPUT pin does", "Why an LED needs a resistor", "setup(), loop() and delay()"],
    intro:
      "Pin D13 can be set to 5 V (HIGH) or 0 V (LOW) by your code. Wire an LED to it through a resistor, and your code decides when it glows.",
    steps: [
      build(
        P("led1", "led", 10, 5, { color: "red" }),
        "Plug in a red LED",
        "Put the long leg (+, the anode) in column 10 and the short leg (−) in column 11, row a. The glowing outline shows the spot.",
      ),
      build(
        P("r1", "resistor", 11, 3, { ohms: 220 }),
        "Add a 220 Ω resistor",
        "From column 11 to column 15, row c. It limits the current to about 12 mA so the LED doesn't burn out. Its bands read red, red, brown: 22 × 10 = 220 Ω.",
      ),
      build(
        W("w1", "uno:D13", "e10", "yellow"),
        "Wire D13 to the LED's long leg",
        "Pick the Wire tool, click the D13 pin on the Uno, then a hole in column 10. The five holes a–e of a column are joined inside, so any of them reaches the LED.",
      ),
      build(W("w2", "e15", "uno:GND-3", "black"), "Wire the resistor to GND", "Join column 15 to a GND pin. Current needs a way back to the board to flow at all."),
      RUN,
      {
        kind: "watch",
        title: "Watch it blink",
        detail: "The LED turns on for one second and off for one second. The Uno's own small L LED blinks too: it is also wired to D13.",
        watch: (c, m) => {
          const on = ledLevel(c) > 0.3;
          if (m.last === undefined) m.last = on ? 1 : 0;
          if ((on ? 1 : 0) !== m.last) {
            m.last = on ? 1 : 0;
            m.flips = (m.flips ?? 0) + 1;
          }
          return (m.flips ?? 0) >= 3;
        },
      },
    ],
    sketch: `// Blink: switch an LED on and off every second.
const int ledPin = 13;   // the LED is wired to D13

void setup() {
  pinMode(ledPin, OUTPUT);     // D13 will drive the LED
}

void loop() {
  digitalWrite(ledPin, HIGH);  // 5 V: the LED turns on
  delay(1000);                 // wait 1000 ms = 1 second
  digitalWrite(ledPin, LOW);   // 0 V: the LED turns off
  delay(1000);
}
`,
    tryThis: ["Change both delays to 200 for a fast blink.", "Make it flash: on for 100 ms, off for 900 ms.", "Remove pinMode and see what happens to the LED (and read the note)."],
    done: "You controlled real current with code. Every robot starts with this: an output pin switching something on and off.",
  },
  {
    id: "button",
    title: "Button controls an LED",
    blurb: "Read a pushbutton with digitalRead and light an LED while it's held.",
    minutes: 10,
    partsList: ["Pushbutton", "10 kΩ resistor", "Red LED", "220 Ω resistor", "8 jumper wires"],
    learn: ["What an INPUT pin reads", "Why a pull-down resistor stops a pin from floating", "if / else"],
    intro:
      "An input pin measures the voltage on it: above about 3 V it reads HIGH, below about 1.5 V it reads LOW. The button joins D2 to 5 V when pressed; a 10 kΩ resistor pulls D2 down to 0 V when it isn't.",
    steps: [
      build(
        P("b1", "button", 14, 1),
        "Plug the button across the middle gap",
        "Its four legs go in columns 14 and 16, rows e and f. The gap splits each column, and the button bridges it.",
      ),
      build(
        P("r1", "resistor", 16, -4, { ohms: 10000 }),
        "Add the 10 kΩ pull-down resistor",
        "From column 16 to column 20, row h. Bands: brown, black, orange = 10 × 1000 = 10 kΩ.",
      ),
      build(P("led1", "led", 24, 5, { color: "red" }), "Plug in the LED", "Long leg (+) in column 24, short leg in column 25, row a."),
      build(P("r2", "resistor", 25, 3, { ohms: 220 }), "Add the 220 Ω resistor", "From column 25 to column 29, row c, in series with the LED."),
      build(W("w1", "uno:5V", "T+1", "red"), "Bring 5V to the top + rail", "Wire the Uno's 5V pin to the top red (+) rail. Now every hole on that line is 5 V."),
      build(W("w2", "uno:GND-2", "T-1", "black"), "Bring GND to the top − rail", "Wire a GND pin to the top blue (−) rail."),
      build(W("w3", "T+12", "a14", "red"), "Give the button 5V", "Wire the + rail to column 14 (the button's left side)."),
      build(W("w4", "uno:D2", "a16", "yellow"), "Wire D2 to the button's right side", "Column 16, top half. This is the pin the code reads."),
      build(W("w5", "j20", "B-17", "black"), "Ground the pull-down resistor", "Column 20 to the bottom − rail."),
      build(W("w6", "T-25", "B-25", "black"), "Join the two − rails", "The top and bottom rails aren't connected inside, so link them with a wire."),
      build(W("w7", "uno:D13", "e24", "orange"), "Wire D13 to the LED", "D13 to column 24, the LED's long leg."),
      build(W("w8", "d29", "T-24", "black"), "Ground the LED's resistor", "Column 29 to the top − rail."),
      RUN,
      {
        kind: "watch",
        title: "Hold the button",
        detail: "Click and hold the button in 3D: the LED lights. Let go: it goes out.",
        watch: (c, m) => {
          const pressed = c.pressed.some((id) => c.parts.some((p) => p.id === id && p.type === "button"));
          const lit = ledLevel(c) > 0.3;
          if (pressed && lit) m.onPress = 1;
          if (!pressed && !lit && m.onPress) m.offRelease = 1;
          return !!m.onPress && !!m.offRelease;
        },
      },
    ],
    sketch: `// Button: the LED is on while the button is held down.
const int buttonPin = 2;   // the button joins D2 to 5 V
const int ledPin = 13;

void setup() {
  pinMode(buttonPin, INPUT);   // the 10 kΩ resistor pulls it LOW
  pinMode(ledPin, OUTPUT);
}

void loop() {
  int state = digitalRead(buttonPin);   // HIGH (1) or LOW (0)
  if (state == HIGH) {
    digitalWrite(ledPin, HIGH);
  } else {
    digitalWrite(ledPin, LOW);
  }
}
`,
    tryThis: [
      "Swap HIGH and LOW inside the if, so the button turns the LED off.",
      "Remove the 10 kΩ resistor and read the warning: the pin is floating.",
      "Use INPUT_PULLUP with no resistor: then pressed reads LOW. Wire the button's other side to GND instead of 5V.",
    ],
    done: "You read the outside world. Every sensor, switch and keyboard key works on this idea: a pin that reads HIGH or LOW.",
  },
  {
    id: "dimmer",
    title: "Dim an LED with a knob",
    blurb: "Read a potentiometer with analogRead and set the LED's brightness with PWM.",
    minutes: 10,
    partsList: ["10 kΩ potentiometer", "Green LED", "220 Ω resistor", "5 jumper wires"],
    learn: ["Analog input: 0–5 V becomes 0–1023", "PWM: fast on/off that looks like dimming", "map() and the Serial Monitor"],
    intro:
      "The knob is a voltage divider: its middle leg gives any voltage from 0 to 5 V. analogRead turns that into a number from 0 to 1023. analogWrite on a ~ pin switches the LED on and off 490 times a second; the share of time it is on sets how bright it looks.",
    steps: [
      build(P("p1", "pot", 3, 5, { pos: 0.5 }), "Plug in the potentiometer", "Its three legs go in columns 3, 5 and 7, row a."),
      build(P("led1", "led", 18, 5, { color: "green" }), "Plug in a green LED", "Long leg (+) in column 18, short leg in column 19, row a."),
      build(P("r1", "resistor", 19, 3, { ohms: 220 }), "Add the 220 Ω resistor", "From column 19 to column 23, row c."),
      build(W("w1", "uno:GND-1", "e3", "black"), "GND to the knob's left leg", "Column 3."),
      build(W("w2", "uno:A0", "e5", "yellow"), "A0 to the middle leg (the wiper)", "Column 5. This leg's voltage changes as you turn the knob."),
      build(W("w3", "uno:5V", "e7", "red"), "5V to the knob's right leg", "Column 7."),
      build(W("w4", "uno:D9", "e18", "orange"), "D9 to the LED", "D9 has a ~ next to it on the board: it can do PWM."),
      build(W("w5", "e23", "uno:GND-3", "black"), "Ground the resistor", "Column 23 to GND."),
      RUN,
      {
        kind: "watch",
        title: "Turn the knob",
        detail: "Click the potentiometer and drag its knob slider. The LED dims and brightens, and the Serial tab shows the numbers.",
        watch: (c, m) => {
          const b = ledLevel(c);
          m.lo = Math.min(m.lo ?? 9, b);
          m.hi = Math.max(m.hi ?? 0, b);
          return m.hi - m.lo > 0.35;
        },
      },
    ],
    sketch: `// Dimmer: the knob sets the LED's brightness.
const int knobPin = A0;   // the potentiometer's middle leg
const int ledPin = 9;     // a PWM pin (marked ~)

void setup() {
  pinMode(ledPin, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int reading = analogRead(knobPin);                 // 0 to 1023
  int brightness = map(reading, 0, 1023, 0, 255);    // 0 to 255
  analogWrite(ledPin, brightness);
  Serial.print("Knob: ");
  Serial.print(reading);
  Serial.print("  brightness: ");
  Serial.println(brightness);
  delay(100);
}
`,
    tryThis: [
      "Change map(…, 0, 255) to map(…, 255, 0) so the knob works backwards.",
      "Move the LED wire from D9 to D8 and change ledPin to 8: D8 has no ~, so it can only be fully on or off.",
      "Divide instead of map: brightness = reading / 4;",
    ],
    readout: { label: "Brightness", pattern: /brightness:\s*(-?\d+)/, unit: "/ 255" },
    done: "You turned a twist of a knob into a number and back into light. Volume knobs, joysticks and dimmers all work this way.",
  },
  {
    id: "nightlight",
    title: "Night light",
    blurb: "A photoresistor senses the light. When it gets dark, the LED turns on.",
    minutes: 10,
    partsList: ["Photoresistor", "10 kΩ resistor", "Yellow LED", "220 Ω resistor", "5 jumper wires"],
    learn: ["A sensor in a voltage divider", "Thresholds: turning a reading into a decision"],
    intro:
      "A photoresistor's resistance drops in bright light (about 10 kΩ) and rises in the dark (about 1 MΩ). With a fixed 10 kΩ resistor it forms a divider, so the voltage on A0 rises with the light.",
    steps: [
      build(P("ldr1", "ldr", 4, 5, { light: 0.9 }), "Plug in the photoresistor", "Its legs go in columns 4 and 6, row a. It has no + or −."),
      build(P("r1", "resistor", 6, 3, { ohms: 10000 }), "Add the 10 kΩ resistor", "From column 6 to column 10, row c."),
      build(P("led1", "led", 18, 5, { color: "yellow" }), "Plug in a yellow LED", "Long leg (+) in column 18, short leg in column 19."),
      build(P("r2", "resistor", 19, 3, { ohms: 220 }), "Add the 220 Ω resistor", "From column 19 to column 23, row c."),
      build(W("w1", "uno:5V", "e4", "red"), "5V to the photoresistor", "Column 4."),
      build(W("w2", "uno:A0", "e6", "yellow"), "A0 to the middle of the divider", "Column 6, where the photoresistor meets the 10 kΩ resistor."),
      build(W("w3", "e10", "uno:GND-1", "black"), "Ground the 10 kΩ resistor", "Column 10 to GND."),
      build(W("w4", "uno:D9", "e18", "orange"), "D9 to the LED", "Column 18."),
      build(W("w5", "e23", "uno:GND-3", "black"), "Ground the LED's resistor", "Column 23 to GND."),
      RUN,
      {
        kind: "watch",
        title: "Make it dark, then bright",
        detail: "Click the photoresistor and slide the light level down: the LED turns on. Slide it up: it turns off.",
        watch: (c, m) => {
          const light = Math.min(1, ...ofType(c, "ldr").map((p) => p.props.light ?? 0.6));
          const lit = ledLevel(c) > 0.3;
          if (light < 0.5 && lit) m.dark = 1;
          if (light > 0.7 && !lit) m.bright = 1;
          return !!m.dark && !!m.bright;
        },
      },
    ],
    sketch: `// Night light: the LED turns on when it gets dark.
const int sensorPin = A0;
const int ledPin = 9;
const int threshold = 200;   // below this counts as dark

void setup() {
  pinMode(ledPin, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int light = analogRead(sensorPin);   // more light = bigger number
  Serial.print("Light: ");
  Serial.println(light);

  if (light < threshold) {
    digitalWrite(ledPin, HIGH);   // dark: night light on
  } else {
    digitalWrite(ledPin, LOW);    // bright: off
  }
  delay(200);
}
`,
    tryThis: [
      "Change threshold to 400, so it turns on earlier in the evening.",
      "Make it fade instead of switching: analogWrite(ledPin, map(light, 0, 600, 255, 0)); (use constrain to keep it in 0–255).",
    ],
    readout: { label: "Light", pattern: /Light:\s*(-?\d+)/, unit: "/ 1023" },
    done: "Sensor in, decision, action out: that loop is the heart of every robot.",
  },
  {
    id: "distance",
    title: "Distance sensor",
    blurb: "Measure distance with sound using the HC-SR04, and print it in centimetres.",
    minutes: 10,
    partsList: ["HC-SR04 ultrasonic sensor", "4 jumper wires"],
    learn: ["How echo timing turns into distance", "pulseIn() and delayMicroseconds()", "float maths"],
    intro:
      "The HC-SR04 sends a burst of 40 kHz sound when its Trig pin gets a 10 µs pulse. Its Echo pin then stays HIGH for as long as the sound took to bounce back. Sound travels 0.0343 cm per microsecond, there and back.",
    steps: [
      build(P("u1", "hcsr04", 14, -6, { distance: 30 }), "Stand the sensor on the breadboard", "Its four pins go in row j, columns 14 to 17: VCC, Trig, Echo, GND."),
      build(W("w1", "uno:5V", "f14", "red"), "5V to VCC", "Column 14."),
      build(W("w2", "uno:D7", "f15", "yellow"), "D7 to Trig", "Column 15. The Uno sends the start pulse on this pin."),
      build(W("w3", "uno:D8", "f16", "green"), "D8 to Echo", "Column 16. The Uno times the echo pulse on this pin."),
      build(W("w4", "uno:GND-3", "f17", "black"), "GND to GND", "Column 17."),
      RUN,
      {
        kind: "watch",
        title: "Move the object",
        detail: "Click the sensor and slide the distance. The Serial Monitor and the big readout follow it.",
        watch: (c, m) => {
          const d = lastNumber(c.serial, /Distance:\s*(-?[\d.]+)/);
          if (d === null || d <= 0) return false;
          m.lo = Math.min(m.lo ?? 1e9, d);
          m.hi = Math.max(m.hi ?? 0, d);
          return m.hi - m.lo > 20;
        },
      },
    ],
    sketch: `// Distance: time an ultrasonic echo and turn it into centimetres.
const int trigPin = 7;
const int echoPin = 8;

void setup() {
  pinMode(trigPin, OUTPUT);
  pinMode(echoPin, INPUT);
  Serial.begin(9600);
}

void loop() {
  // a 10 µs HIGH pulse on Trig starts one measurement
  digitalWrite(trigPin, LOW);
  delayMicroseconds(2);
  digitalWrite(trigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(trigPin, LOW);

  // Echo stays HIGH for as long as the sound took to come back
  unsigned long duration = pulseIn(echoPin, HIGH);

  // 0.0343 cm per µs, and the sound went there and back
  float cm = duration * 0.0343 / 2;

  Serial.print("Distance: ");
  Serial.print(cm);
  Serial.println(" cm");
  delay(250);
}
`,
    tryThis: ["Print the distance in inches as well: cm / 2.54.", "Add an LED on another pin that lights when something is closer than 10 cm.", "Remove the trigger pulse lines and see what pulseIn returns."],
    readout: { label: "Distance", pattern: /Distance:\s*(-?[\d.]+)/, unit: "cm" },
    done: "You measured the world with sound, the way bats and parking sensors do. Robots use this to avoid walls.",
  },
  {
    id: "motor",
    title: "Drive a DC motor",
    blurb: "Switch a motor through a transistor, and learn why a pin can't power it directly.",
    minutes: 15,
    partsList: ["DC motor", "PN2222A transistor", "1 kΩ resistor", "1N4001 diode", "5 jumper wires"],
    learn: ["Why a pin can't power a motor", "A transistor as a switch", "Why the diode is there"],
    intro:
      "An Uno pin can give about 20 mA safely (40 mA at most). A small motor wants well over 100 mA, so powering it from a pin would damage the chip. Instead the pin sends a tiny current into a transistor's base, and the transistor lets the big current flow from 5V through the motor.",
    steps: [
      build(P("q1", "transistor", 10, 5), "Plug in the transistor", "Flat side facing you, in columns 10, 11 and 12 of row a. Its legs are E (emitter), B (base), C (collector), left to right. That order is for the PN2222A; other transistors can differ, so check the datasheet of yours."),
      build(P("r1", "resistor", 11, 3, { ohms: 1000 }), "Add the 1 kΩ base resistor", "From column 11 (the base) to column 15, row c. It keeps the pin's current small."),
      build(W("w1", "uno:D9", "e15", "orange"), "D9 to the base resistor", "Column 15. A HIGH on D9 turns the transistor on."),
      build(W("w2", "e10", "uno:GND-3", "black"), "Emitter to GND", "Column 10 to GND."),
      build(P("m1", "motor", 14, -6), "Plug in the motor's leads", "Red lead in column 14, black lead in column 16, row j."),
      build(W("w3", "uno:5V", "f14", "red"), "5V to the motor's red lead", "Column 14 (bottom half). The motor's current comes from 5V, not from the pin."),
      build(W("w4", "d12", "f16", "blue"), "Collector to the motor's black lead", "Column 12 (top) to column 16 (bottom). When the transistor is on, current flows 5V → motor → transistor → GND."),
      build(
        P("d1", "diode", 16, -3, {}, 2),
        "Add the 1N4001 diode across the motor",
        "From column 16 to column 12, row g, with its silver stripe towards column 12. When the motor stops it kicks back a voltage spike; the diode soaks it up.",
      ),
      build(W("w5", "h14", "h12", "red"), "Join the diode's stripe end to 5V", "Column 14 to column 12, bottom half. Now the stripe side is on 5V."),
      RUN,
      {
        kind: "watch",
        title: "Watch it spin and stop",
        detail: "The motor runs for 2 seconds, then stops for 2. Turn on Current flow to see the big current loop through the motor.",
        watch: (c, m) => {
          const s = Math.max(0, ...ofType(c, "motor").map((p) => c.sim.parts[p.id]?.speed ?? 0));
          if (s > 0.4) m.spun = 1;
          if (s < 0.05 && m.spun) m.stopped = 1;
          return !!m.spun && !!m.stopped;
        },
      },
    ],
    sketch: `// Motor: a transistor lets a small pin current switch a big motor current.
const int motorPin = 9;   // to the transistor's base, through 1 kΩ

void setup() {
  pinMode(motorPin, OUTPUT);
}

void loop() {
  analogWrite(motorPin, 200);   // about 80 % speed (PWM)
  delay(2000);
  analogWrite(motorPin, 0);     // stop
  delay(2000);
}
`,
    tryThis: [
      "Try 120 instead of 200 to run it slower.",
      "Ramp up smoothly: for (int s = 0; s <= 255; s += 5) { analogWrite(motorPin, s); delay(50); }",
      "Look at the Checks: wire the motor straight to a pin instead and read why that's dangerous.",
    ],
    done: "You used a small signal to control a big load. Every robot's wheels, pumps and fans are driven this way.",
  },
  {
    id: "servo",
    title: "Sweep a servo",
    blurb: "Move an SG90 servo's arm to exact angles with the Servo library.",
    minutes: 5,
    partsList: ["SG90 servo", "3 jumper wires"],
    learn: ["How a servo pulse sets an angle", "Libraries and #include", "for loops"],
    intro:
      "A servo has a motor, gears and a position sensor inside. Every 20 ms it gets a pulse: about 0.5 ms long means 0°, about 2.4 ms means 180°. The Servo library makes those pulses for you.",
    steps: [
      build(P("s1", "servo", 14, -6), "Plug in the servo's connector", "Brown, red and orange wires go in columns 14, 15 and 16, row j."),
      build(W("w1", "uno:GND-1", "f14", "black"), "GND to the brown wire", "Column 14."),
      build(W("w2", "uno:5V", "f15", "red"), "5V to the red wire", "Column 15. A real servo can pull more current than USB likes when it moves fast: for bigger servos use a separate supply."),
      build(W("w3", "uno:D9", "f16", "orange"), "D9 to the orange (signal) wire", "Column 16."),
      RUN,
      {
        kind: "watch",
        title: "Watch it sweep",
        detail: "The arm sweeps from 0° to 180° and back, one degree every 15 ms.",
        watch: (c, m) => {
          for (const p of ofType(c, "servo")) {
            const a = c.sim.parts[p.id]?.angle;
            if (a === undefined) continue;
            if (a < 10) m.low = 1;
            if (a > 170) m.high = 1;
          }
          return !!m.low && !!m.high;
        },
      },
    ],
    sketch: `// Sweep: move a servo from 0° to 180° and back.
#include <Servo.h>

Servo myServo;   // one servo object

void setup() {
  myServo.attach(9);   // signal wire on D9
}

void loop() {
  for (int angle = 0; angle <= 180; angle += 1) {
    myServo.write(angle);
    delay(15);
  }
  for (int angle = 180; angle >= 0; angle -= 1) {
    myServo.write(angle);
    delay(15);
  }
}
`,
    tryThis: ["Sweep only from 45° to 135°.", "Change delay(15) to delay(5) for a fast sweep.", "Jump between 0 and 180 with a 1 second delay."],
    done: "You controlled position, not just on and off. Robot arms, steering and camera mounts all use servos.",
  },
  // ---------------- Raspberry Pi Pico + MicroPython ----------------
  {
    id: "pico-blink",
    board: "pico",
    title: "Pico: blink the board LED",
    blurb: "Your first MicroPython program: flash the green LED on the Pico itself.",
    minutes: 3,
    partsList: ["Raspberry Pi Pico (already on the breadboard)"],
    learn: ["import and the machine module", "Pin(25, Pin.OUT) and toggle()", "while True: loops and time.sleep()"],
    intro:
      "The Pico has a small green LED soldered next to its USB socket, wired to GP25, a pin that isn't on the header. No wiring needed: the Pico is already pushed into the breadboard and powered from USB.",
    steps: [
      RUN_PY,
      {
        kind: "watch",
        title: "Watch it blink",
        detail: "The green LED by the USB socket turns on for half a second, then off for half a second.",
        watch: (c, m) => {
          const on = pinHigh(c, "GP25") ? 1 : 0;
          if (m.last === undefined) m.last = on;
          if (on !== m.last) {
            m.last = on;
            m.flips = (m.flips ?? 0) + 1;
          }
          return (m.flips ?? 0) >= 3;
        },
      },
    ],
    sketch: `# Blink: flash the Pico's own LED.
from machine import Pin
import time

led = Pin(25, Pin.OUT)   # GP25 is wired to the LED on the board

while True:
    led.toggle()         # on if it was off, off if it was on
    time.sleep(0.5)      # wait half a second
`,
    tryThis: [
      "Change 0.5 to 0.1 for a fast blink.",
      'Use Pin("LED", Pin.OUT): the name "LED" means the board LED on any Pico.',
      "Replace toggle() with led.value(1), a sleep, led.value(0), a sleep: a flash that is on longer than off.",
    ],
    done: "You ran Python on a microcontroller. The same few lines blink an LED on every Pico ever made.",
  },
  {
    id: "pico-button",
    board: "pico",
    title: "Pico: button with a pull-up",
    blurb: "Read a button with the Pico's built-in pull-up resistor and light an LED while it's held.",
    minutes: 10,
    partsList: ["Pushbutton", "Red LED", "220 Ω resistor", "3 jumper wires"],
    learn: ["Pin.IN with Pin.PULL_UP", "Why pressed reads 0", "if / else in Python"],
    intro:
      "Pin.PULL_UP turns on a resistor inside the Pico (about 50–80 kΩ) that pulls GP14 up to 3.3 V, so it reads 1. The button joins GP14 to GND when pressed, and then it reads 0. No extra resistor needed for the button.",
    steps: [
      build(
        P("led1", "led", 20, -5, { color: "red" }),
        "Plug in a red LED next to GP15",
        "Long leg (+) in column 20, short leg in column 21, row i. Column 20 below the Pico is joined to pin 20: GP15.",
      ),
      build(P("r1", "resistor", 21, -6, { ohms: 220 }), "Add a 220 Ω resistor", "From column 21 to column 25, row j. Bands: red, red, brown."),
      build(W("w1", "g25", "i18", "black"), "Wire the resistor to GND", "Column 25 to column 18, row i. Pin 18 of the Pico is a GND pin."),
      build(
        P("b1", "button", 24, 1),
        "Plug the button across the middle gap",
        "Its legs go in columns 24 and 26, rows e and f. Press it and column 24 is joined to column 26.",
      ),
      build(W("w2", "j19", "j24", "yellow"), "Wire GP14 to the button", "Column 19, row j (pin 19: GP14) to column 24, row j."),
      build(W("w3", "a26", "a18", "black"), "Wire the button's other side to GND", "Column 26 to column 18, row a. Pin 23 above the Pico is GND too."),
      RUN_PY,
      {
        kind: "watch",
        title: "Hold the button",
        detail: "Click and hold the button in 3D: the LED lights. Let go: it goes out.",
        watch: (c, m) => {
          const pressed = c.pressed.some((id) => c.parts.some((p) => p.id === id && p.type === "button"));
          const lit = ledLevel(c) > PICO_LIT;
          if (pressed && lit) m.onPress = 1;
          if (!pressed && !lit && m.onPress) m.offRelease = 1;
          return !!m.onPress && !!m.offRelease;
        },
      },
    ],
    sketch: `# Button: the LED is on while the button is held down.
from machine import Pin
import time

button = Pin(14, Pin.IN, Pin.PULL_UP)   # reads 1 until pressed
led = Pin(15, Pin.OUT)

while True:
    if button.value() == 0:   # pressed: joined to GND
        led.value(1)
    else:
        led.value(0)
    time.sleep_ms(10)         # check 100 times a second
`,
    tryThis: [
      "Make the button turn the LED off instead: swap led.value(1) and led.value(0).",
      "Remove Pin.PULL_UP and read the warning: GP14 is floating when the button is up.",
      'Add print("pressed") inside the if, and watch the Serial Monitor (the Pico\'s REPL output).',
    ],
    done: "You read a button with no extra resistor: the Pico's built-in pull-up did the job.",
  },
  {
    id: "pico-fade",
    board: "pico",
    title: "Pico: fade an LED with PWM",
    blurb: "Breathe an LED in and out with PWM and duty_u16.",
    minutes: 8,
    partsList: ["Red LED", "220 Ω resistor", "1 jumper wire"],
    learn: ["PWM(Pin(15)) and freq()", "duty_u16: 0 to 65535", "for loops with range()"],
    intro:
      "PWM switches the pin on and off very fast: 1000 times a second here. duty_u16 sets how much of each cycle it is on, from 0 (never) to 65535 (always). Your eye sees the average, so the LED looks dimmer or brighter. Every Pico GPIO pin can do PWM.",
    steps: [
      build(
        P("led1", "led", 20, -5, { color: "red" }),
        "Plug in a red LED next to GP15",
        "Long leg (+) in column 20, short leg in column 21, row i. Column 20 below the Pico is joined to pin 20: GP15.",
      ),
      build(P("r1", "resistor", 21, -6, { ohms: 220 }), "Add a 220 Ω resistor", "From column 21 to column 25, row j."),
      build(W("w1", "g25", "i18", "black"), "Wire the resistor to GND", "Column 25 to column 18, row i: pin 18 is a GND pin."),
      RUN_PY,
      {
        kind: "watch",
        title: "Watch it breathe",
        detail: "The LED fades up over about half a second, then back down, again and again.",
        watch: (c, m) => {
          const b = ledLevel(c);
          m.lo = Math.min(m.lo ?? 9, b);
          m.hi = Math.max(m.hi ?? 0, b);
          return m.hi - m.lo > PICO_LIT * 1.5;
        },
      },
    ],
    sketch: `# Fade: PWM makes the LED breathe in and out.
from machine import Pin, PWM
import time

led = PWM(Pin(15))   # GP15, pin 20
led.freq(1000)       # 1000 on/off cycles a second

while True:
    for duty in range(0, 65536, 2048):        # brighter
        led.duty_u16(duty)
        time.sleep_ms(10)
    for duty in range(65535, -1, -2048):      # dimmer
        led.duty_u16(duty)
        time.sleep_ms(10)
`,
    tryThis: [
      "Change 2048 to 512 for a slow, smooth fade.",
      "Stop at half brightness: use range(0, 32768, 2048).",
      "Print each duty value and watch the Serial Monitor.",
    ],
    done: "You made an 'analog' brightness from a pin that can only be on or off. Motor speed control works the same way.",
  },
  {
    id: "pico-knob",
    board: "pico",
    title: "Pico: read a knob",
    blurb: "Read a potentiometer on GP26 with read_u16, and print it as a number and a voltage.",
    minutes: 10,
    partsList: ["10 kΩ potentiometer", "3 jumper wires"],
    learn: ["ADC(26): the Pico's analog input", "read_u16: 0 to 65535", "Turning a reading into volts"],
    intro:
      "The knob is a voltage divider between 3.3 V and GND: its middle leg (the wiper) gives anything from 0 to 3.3 V. GP26 is also ADC0, an analog input. The ADC measures 12 bits (0–4095); read_u16 scales that to 0–65535.",
    steps: [
      build(P("p1", "pot", 24, 5, { pos: 0.5 }), "Plug in the potentiometer", "Its three legs go in columns 24, 26 and 28, row a."),
      build(W("w1", "b5", "e24", "red"), "3V3 to the knob's left leg", "Column 5, row b (pin 36: 3V3 OUT) to column 24."),
      build(W("w2", "b10", "e26", "yellow"), "GP26 to the middle leg", "Column 10, row b (pin 31: GP26, ADC0) to column 26, the wiper."),
      build(W("w3", "b8", "e28", "black"), "AGND to the knob's right leg", "Column 8, row b (pin 33: AGND, the quiet ground for analog) to column 28."),
      RUN_PY,
      {
        kind: "watch",
        title: "Turn the knob",
        detail: "Click the potentiometer and drag its knob slider. The numbers in the Serial Monitor and the big readout follow it.",
        watch: (c, m) => {
          const v = lastNumber(c.serial, /Knob:\s*(\d+)/);
          if (v === null) return false;
          m.lo = Math.min(m.lo ?? 1e9, v);
          m.hi = Math.max(m.hi ?? -1, v);
          return m.hi - m.lo > 20000;
        },
      },
    ],
    sketch: `# Knob: read a potentiometer on GP26 (ADC0).
from machine import ADC
import time

knob = ADC(26)

while True:
    value = knob.read_u16()          # 0 to 65535
    volts = value * 3.3 / 65535      # back to a voltage
    print("Knob:", value, "  volts:", round(volts, 2))
    time.sleep_ms(200)
`,
    tryThis: [
      "Print a percentage instead: value * 100 // 65535.",
      "Light the board LED when the knob is past halfway: add led = Pin(25, Pin.OUT) and led.value(value > 32768).",
      "Swap the 3V3 and AGND wires: the knob now works backwards.",
    ],
    readout: { label: "Knob", pattern: /Knob:\s*(\d+)/, unit: "/ 65535" },
    done: "You measured a voltage with the Pico's ADC. Light, temperature and joystick sensors are read the same way.",
  },
];

/** The build items of a project, in order. */
export const buildItems = (p: Project): BuildItem[] => p.steps.flatMap((s) => (s.kind === "build" ? [s.item] : []));

/** The finished circuit, for "build it for me". */
export function targetCircuit(p: Project): { parts: PlacedPart[]; wires: Wire[] } {
  const items = buildItems(p);
  return {
    parts: items.flatMap((i) => (i.kind === "part" ? [{ ...i.part, props: { ...i.part.props } }] : [])),
    wires: items.flatMap((i) => (i.kind === "wire" ? [{ ...i.wire }] : [])),
  };
}
