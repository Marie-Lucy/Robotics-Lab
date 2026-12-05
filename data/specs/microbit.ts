import type { BoardSpec, Pin } from "../types";
import { pin, tipGnd } from "./tips";

/*
 * BBC micro:bit V2, front side up, edge connector along the bottom (y = 0).
 * Board 51.60 × 42.00 mm and ring centres (4.21, 14.37, 25.80, 37.23, 47.39 at y 6.86):
 * official assembly drawing (microbit-foundation/dev-docs hardware/assets/
 * microbit-v2-assembly-front.png).
 * Strip order and signals: dev-docs hardware/edge-connector.mdx (V2 table). The edge has
 * 40 positions at 1.27 mm pitch; each ring takes 4, and the 3V / GND rings have a small
 * strip on each side. Position 0 sits at x = 1.035 mm, which puts the ring centres
 * exactly on the drawing's dimensions.
 */

const slotX = (i: number) => 1.035 + i * 1.27;
const STRIP_Y = 2.55;
const RING_Y = 6.86;
const STRIP = { w: 1.0, d: 4.8 };
const RING = { w: 6.2, d: 6.2 };
const V = "3.3 V";

const strip = (id: string, slot: number, groups: Pin["groups"], tip: string, roles?: string[], name?: string) =>
  pin(id, slotX(slot), STRIP_Y, groups, tip, { pad: STRIP, roles, name, silk: "" });

const shared = (what: string) => `It is shared with ${what}, so it is busy unless you turn that feature off in your code.`;

const ring = (n: 0 | 1 | 2, slot: number) =>
  pin(
    `P${n}`,
    slotX(slot),
    RING_Y,
    ["gpio", "analog"],
    `Pin ${n}: a big ring for a crocodile clip or a 4 mm banana plug. It is a GPIO pin (ON is ${V}, OFF is 0 V), an analog input (0 to 3.3 V becomes 0 to 1023) and a touch sensor.`,
    { pad: RING, roles: ["Analog", "Touch", "PWM"], silk: `${n}` },
  );

const pins: Pin[] = [
  strip("P3", 0, ["gpio", "analog"], `P3: a small edge pin. ${shared("LED display column 3")} It can read analog voltages.`, ["LED col 3", "Analog"]),
  ring(0, 2.5),
  strip("P4", 5, ["gpio", "analog"], `P4: a small edge pin. ${shared("LED display column 1")} It can read analog voltages.`, ["LED col 1", "Analog"]),
  strip("P5", 6, ["gpio"], "P5: wired to button A. Read the button here, or use it as GPIO if you never press A.", ["Button A"]),
  strip("P6", 7, ["gpio"], `P6: a small edge pin. ${shared("LED display column 4")}`, ["LED col 4"]),
  strip("P7", 8, ["gpio"], `P7: a small edge pin. ${shared("LED display column 2")}`, ["LED col 2"]),
  ring(1, 10.5),
  strip("P8", 13, ["gpio"], `P8: a free GPIO pin. It can be ON (${V}) or OFF (0 V).`),
  strip("P9", 14, ["gpio"], `P9: a GPIO pin. It can also be used for NFC, which is off by default.`, ["NFC"]),
  strip("P10", 15, ["gpio", "analog"], `P10: ${shared("LED display column 5")} It can read analog voltages.`, ["LED col 5", "Analog"]),
  strip("P11", 16, ["gpio"], "P11: wired to button B. Read the button here, or use it as GPIO if you never press B.", ["Button B"]),
  strip("P12", 17, ["other"], "P12: reserved for accessibility add-ons. Best left free."),
  ring(2, 19.5),
  strip("P13", 22, ["gpio", "comm"], "P13: a GPIO pin, and SCK (the clock) for the SPI bus.", ["SPI SCK"]),
  strip("P14", 23, ["gpio", "comm"], "P14: a GPIO pin, and MISO for the SPI bus.", ["SPI MISO"]),
  strip("P15", 24, ["gpio", "comm"], "P15: a GPIO pin, and MOSI for the SPI bus.", ["SPI MOSI"]),
  strip("P16", 25, ["gpio"], `P16: a free GPIO pin. It can be ON (${V}) or OFF (0 V).`),
  strip("3V-a", 26, ["power"], "3V: a small strip joined to the 3V ring.", undefined, "3V"),
  pin(
    "3V",
    slotX(28.5),
    RING_Y,
    ["power"],
    "3V: the board's 3.3 V supply. Power a sensor from here, or feed in 3 V from batteries to run the micro:bit.",
    { pad: RING, silk: "3V" },
  ),
  strip("3V-b", 31, ["power"], "3V: a small strip joined to the 3V ring.", undefined, "3V"),
  strip("P19", 32, ["gpio", "comm"], "P19: SCL, the clock line of the I2C bus. The motion sensor already uses this bus.", ["I2C SCL"]),
  strip("P20", 33, ["gpio", "comm"], "P20: SDA, the data line of the I2C bus. The motion sensor already uses this bus.", ["I2C SDA"]),
  strip("GND-a", 34, ["ground"], "GND: a small strip joined to the GND ring.", undefined, "GND"),
  pin("GND", slotX(36.5), RING_Y, ["ground"], tipGnd("GND ring"), { pad: RING, silk: "GND" }),
  strip("GND-b", 39, ["ground"], "GND: a small strip joined to the GND ring.", undefined, "GND"),
];

export const MICROBIT: BoardSpec = {
  id: "microbit",
  name: "BBC micro:bit V2",
  short: "micro:bit",
  kind: "Microcontroller",
  chip: "Nordic nRF52833, Arm Cortex-M4F",
  clock: "64 MHz",
  logicVoltage: "3.3 V",
  counts: [
    { label: "Edge pins", value: "25" },
    { label: "LEDs", value: "25" },
    { label: "Buttons + touch logo", value: "2" },
  ],
  memory: [
    { label: "Flash", value: "512 KB" },
    { label: "RAM", value: "128 KB" },
    { label: "Built in", value: "Speaker, microphone, motion sensor, compass, Bluetooth" },
  ],
  goodFor:
    "Learning to code with blocks or Python in a classroom: it already has lights, buttons, a speaker and sensors, so it does things before you wire anything.",
  explainer:
    "A microcontroller: one chip that runs a single program the moment it gets power, packed onto a board full of ready-made parts.",
  gpioNote:
    "The three big rings, 0, 1 and 2, are the easy GPIO pins. Many small strips are shared with the LEDs and buttons.",
  size: { w: 51.6, h: 42 },
  pins,
  parts: [
    { id: "matrix", name: "5 × 5 LED display", tip: "25 red LEDs. Show icons, scroll text, or draw a tiny game. They can also sense light." },
    { id: "button-a", name: "Button A", tip: "A push button your code can read. It is wired to pin P5." },
    { id: "button-b", name: "Button B", tip: "A push button your code can read. It is wired to pin P11." },
    { id: "logo", name: "Touch logo", tip: "Touch this gold logo and your program can react, like a third button." },
    { id: "mic-led", name: "Microphone LED", tip: "Lights up when the microphone on the back is listening." },
    { id: "edge", name: "Edge connector", tip: "Gold strips along the bottom. Clip crocodile leads to the big rings, or slide the board into an edge-connector breakout." },
    { id: "usb", name: "Micro-USB port", tip: "On the back: connect a computer to power the board and copy programs onto it." },
    { id: "battery", name: "Battery connector", tip: "On the back: plug in a 2 × AAA battery pack to run without a computer." },
  ],
};
