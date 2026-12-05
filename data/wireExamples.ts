import type { PlacedPart } from "@/sim/parts";
import type { Wire } from "@/sim/simulate";
import type { PinCtl } from "@/sim/uno";

/**
 * Ready-made circuits to load in Wire mode. Grid rows: a=5 … e=1, f=−2 … j=−6.
 * Each one is a correct beginner circuit; the simulator checks them in tests.
 * Pico examples put the Pico in columns 1–20 (sim/bench.ts): its bottom pins
 * 1–20 are in row h, so row i or j of column n reaches pin n.
 */
export type WireExample = {
  id: string;
  name: string;
  blurb: string;
  parts: PlacedPart[];
  wires: Wire[];
  pins: Record<string, PinCtl>;
  /** The board it is for (default: the Uno). */
  board?: "pico";
};

const W = (id: string, a: string, b: string, color: string): Wire => ({ id, a, b, color });

export const WIRE_EXAMPLES: WireExample[] = [
  {
    id: "blink",
    name: "LED + resistor",
    blurb: "D13 lights a red LED through a 220 Ω resistor. Switch D13 between HIGH and LOW.",
    parts: [
      { id: "led1", type: "led", c: 10, r: 5, rot: 0, props: { color: "red" } },
      { id: "r1", type: "resistor", c: 11, r: 3, rot: 0, props: { ohms: 220 } },
    ],
    wires: [W("w1", "uno:D13", "e10", "yellow"), W("w2", "e15", "uno:GND-3", "black")],
    pins: { D13: { mode: "output", high: true } },
  },
  {
    id: "button",
    name: "Button input",
    blurb: "Hold the button: D2 reads HIGH. The 10 kΩ pull-down keeps it LOW when you let go.",
    parts: [
      { id: "b1", type: "button", c: 14, r: 1, rot: 0, props: {} },
      { id: "r1", type: "resistor", c: 16, r: -4, rot: 0, props: { ohms: 10000 } },
    ],
    wires: [
      W("w1", "uno:5V", "T+1", "red"),
      W("w2", "uno:GND-2", "T-1", "black"),
      W("w3", "T+12", "a14", "red"),
      W("w4", "uno:D2", "a16", "yellow"),
      W("w5", "j20", "B-17", "black"),
      W("w6", "T-25", "B-25", "black"),
    ],
    pins: { D2: { mode: "input" } },
  },
  {
    id: "dimmer",
    name: "Dim an LED",
    blurb: "The potentiometer feeds A0. D9 runs PWM: change its duty to dim the green LED.",
    parts: [
      { id: "p1", type: "pot", c: 3, r: 5, rot: 0, props: { pos: 0.5 } },
      { id: "led1", type: "led", c: 18, r: 5, rot: 0, props: { color: "green" } },
      { id: "r1", type: "resistor", c: 19, r: 3, rot: 0, props: { ohms: 220 } },
    ],
    wires: [
      W("w1", "uno:5V", "e3", "red"),
      W("w2", "uno:A0", "e5", "yellow"),
      W("w3", "uno:GND-1", "e7", "black"),
      W("w4", "uno:D9", "e18", "orange"),
      W("w5", "e23", "uno:GND-3", "black"),
    ],
    pins: { D9: { mode: "pwm", duty: 0.5 } },
  },
  {
    id: "motor",
    name: "Motor + transistor",
    blurb: "D9 switches a PN2222A through 1 kΩ; the transistor carries the motor's current from 5V. The diode guards against the motor's voltage spike.",
    parts: [
      { id: "q1", type: "transistor", c: 10, r: 5, rot: 0, props: {} },
      { id: "r1", type: "resistor", c: 11, r: 3, rot: 0, props: { ohms: 1000 } },
      { id: "m1", type: "motor", c: 14, r: -6, rot: 0, props: {} },
      { id: "d1", type: "diode", c: 16, r: -3, rot: 2, props: {} },
    ],
    wires: [
      W("w1", "uno:D9", "e15", "orange"),
      W("w2", "e10", "uno:GND-3", "black"),
      W("w3", "d12", "f16", "blue"),
      W("w4", "uno:5V", "f14", "red"),
      W("w5", "h14", "h12", "red"),
    ],
    pins: { D9: { mode: "output", high: true } },
  },
  {
    id: "servo",
    name: "Servo",
    blurb: "Brown to GND, red to 5V, orange to D9. Set D9 to Servo and pick an angle.",
    parts: [{ id: "s1", type: "servo", c: 14, r: -6, rot: 0, props: {} }],
    wires: [W("w1", "uno:GND-1", "f14", "black"), W("w2", "uno:5V", "f15", "red"), W("w3", "uno:D9", "f16", "orange")],
    pins: { D9: { mode: "servo", angle: 45 } },
  },
  {
    id: "distance",
    name: "Distance sensor",
    blurb: "HC-SR04 on 5V and GND, Trig on D7, Echo on D8. Move the object to change the reading.",
    parts: [{ id: "u1", type: "hcsr04", c: 14, r: -6, rot: 0, props: { distance: 25 } }],
    wires: [
      W("w1", "uno:5V", "f14", "red"),
      W("w2", "uno:D7", "f15", "yellow"),
      W("w3", "uno:D8", "f16", "green"),
      W("w4", "uno:GND-3", "f17", "black"),
    ],
    pins: { D7: { mode: "output", high: false } },
  },
  {
    id: "pico-led",
    board: "pico",
    name: "Pico: LED on GP15",
    blurb: "GP15 (pin 20) lights a red LED through a 220 Ω resistor. Switch GP15 on and off in the Pins tab.",
    parts: [
      {
        id: "led1",
        type: "led",
        c: 20,
        r: -5,
        rot: 0,
        props: { color: "red" },
      },
      {
        id: "r1",
        type: "resistor",
        c: 21,
        r: -6,
        rot: 0,
        props: { ohms: 220 },
      },
    ],
    wires: [W("w1", "g25", "i18", "black")],
    pins: { GP15: { mode: "output", high: true } },
  },
  {
    id: "pico-button",
    board: "pico",
    name: "Pico: button with a pull-up",
    blurb: "GP14 (pin 19) uses its internal pull-up, so it reads 1 until the button joins it to GND.",
    parts: [{ id: "b1", type: "button", c: 24, r: 1, rot: 0, props: {} }],
    wires: [W("w1", "j19", "j24", "yellow"), W("w2", "a26", "a18", "black")],
    pins: { GP14: { mode: "pullup" } },
  },
];
