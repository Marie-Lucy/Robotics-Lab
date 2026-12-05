import type { BoardSpec, Pin } from "../types";
import { EXPLAIN_MCU, PWM_NOTE, pin, tip3v3, tip5v, tipAnalog, tipGnd, tipGpio } from "./tips";

/*
 * Arduino Nano (ATmega328P, classic Mini-USB board), lying with USB on the left.
 * Pad positions: KiCad footprint Arduino_Nano (Module.pretty), rotated so USB is on
 * the left: X = 39.5 - y_kicad, Y = 16.64 - x_kicad. Pads 1–15 form the top row
 * (pad 1 at the far right), pads 16–30 the bottom row (pad 16 at the USB end).
 * Pad names: KiCad symbol MCU_Module:Arduino_Nano_v2.x.
 * Pin roles: ArduinoCore-avr variants/eightanaloginputs (standard + A6, A7).
 * Memory: boards.txt nano (maximum_size 30720 → 2 KB bootloader, data 2048).
 */

const TOP = 16.64;
const BOT = 1.4;
const xTop = (pad: number) => 39.5 - (pad - 1) * 2.54; // pads 1–15
const xBot = (pad: number) => 39.5 - (30 - pad) * 2.54; // pads 16–30
const V = "5 V";
const PWM = new Set([3, 5, 6, 9, 10, 11]);
const SPI: Record<number, string> = { 10: "SS", 11: "MOSI", 12: "MISO", 13: "SCK" };

function d(n: number, x: number, y: number): Pin {
  const id = `D${n}`;
  const roles: string[] = [];
  const groups: Pin["groups"] = ["gpio"];
  const extra: string[] = [];
  if (PWM.has(n)) {
    roles.push("PWM");
    extra.push(PWM_NOTE);
  }
  if (SPI[n]) {
    roles.push(`SPI ${SPI[n]}`);
    groups.push("comm");
    extra.push(`It is also ${SPI[n]} for the SPI bus.`);
  }
  if (n === 2 || n === 3) roles.push("Interrupt");
  if (n === 13) {
    roles.push("Built-in LED");
    extra.push("The built-in L LED is wired here.");
  }
  return pin(id, x, y, groups, tipGpio(id, V, extra.join(" ")), { roles, silk: `D${n}` });
}

const pins: Pin[] = [
  // ---- top row, pads 1–15 (right to left) ----
  pin("D1", xTop(1), TOP, ["gpio", "comm"], tipGpio("D1", V, "It is also TX, the line the board sends serial data on. Leave it free while uploading."), {
    roles: ["UART TX"],
    silk: "TX1",
  }),
  pin("D0", xTop(2), TOP, ["gpio", "comm"], tipGpio("D0", V, "It is also RX, the line the board receives serial data on. Leave it free while uploading."), {
    roles: ["UART RX"],
    silk: "RX0",
  }),
  pin("RESET-1", xTop(3), TOP, ["other"], "RESET: connect this to GND for a moment and the board restarts your program.", { name: "RESET", silk: "RST" }),
  pin("GND-1", xTop(4), TOP, ["ground"], tipGnd(), { name: "GND" }),
  ...Array.from({ length: 11 }, (_, i) => d(2 + i, xTop(5 + i), TOP)),
  // ---- bottom row, pads 16–30 (left to right) ----
  d(13, xBot(16), BOT),
  pin("3V3", xBot(17), BOT, ["power"], tip3v3("3.3V", "It can only give a small current."), { name: "3.3V", silk: "3V3" }),
  pin("AREF", xBot(18), BOT, ["other"], "AREF: analog reference. Feed a voltage here to change the top of the analog range. Most projects leave it empty.", { silk: "REF" }),
  ...Array.from({ length: 8 }, (_, i): Pin => {
    const id = `A${i}`;
    const x = xBot(19 + i);
    if (i >= 6)
      return pin(id, x, BOT, ["analog"], tipAnalog(id, "0 V and 5 V", "1023", "Unlike A0–A5, it can only read analog voltages; it cannot be a digital pin."));
    const groups: Pin["groups"] = ["analog", "gpio"];
    const roles: string[] = [];
    let extra = `It also works as a normal digital pin (pin ${14 + i}).`;
    if (i === 4) {
      groups.push("comm");
      roles.push("I2C SDA");
      extra += " It is also SDA, the I2C data line.";
    }
    if (i === 5) {
      groups.push("comm");
      roles.push("I2C SCL");
      extra += " It is also SCL, the I2C clock line.";
    }
    return pin(id, x, BOT, groups, tipAnalog(id, "0 V and 5 V", "1023", extra), { roles });
  }),
  pin("5V", xBot(27), BOT, ["power"], tip5v("5V", "With USB plugged in, it comes from the computer.")),
  pin("RESET-2", xBot(28), BOT, ["other"], "RESET: connect this to GND for a moment and the board restarts your program.", { name: "RESET", silk: "RST" }),
  pin("GND-2", xBot(29), BOT, ["ground"], tipGnd(), { name: "GND" }),
  pin("VIN", xBot(30), BOT, ["power"], "VIN: feed 7–12 V here to run the Nano without USB. The on-board regulator turns it into 5 V."),
];

export const NANO: BoardSpec = {
  id: "nano",
  name: "Arduino Nano",
  short: "Nano",
  kind: "Microcontroller",
  chip: "ATmega328P",
  clock: "16 MHz",
  logicVoltage: "5 V",
  counts: [
    { label: "Digital I/O", value: "14" },
    { label: "PWM", value: "6" },
    { label: "Analog inputs", value: "8" },
  ],
  memory: [
    { label: "Flash", value: "32 KB (2 KB used by the bootloader)" },
    { label: "SRAM", value: "2 KB" },
    { label: "EEPROM", value: "1 KB" },
  ],
  goodFor:
    "The same brain as the Uno in a stick of gum. It plugs straight into a breadboard, so it suits small builds, wearables and projects that live in a box.",
  explainer: EXPLAIN_MCU,
  gpioNote: "The Nano has 20: D0 to D13, plus A0 to A5. A6 and A7 can only read analog voltages.",
  size: { w: 43.44, h: 18.04 },
  pins,
  parts: [
    { id: "mcu", name: "ATmega328P microcontroller", tip: "The same brain as the Uno, in a tiny surface-mount package turned at an angle." },
    { id: "usb", name: "Mini-USB port", tip: "Power the board and upload programs from your computer through here." },
    { id: "reset", name: "Reset button", tip: "Press it to restart your program from the beginning." },
    { id: "resonator", name: "16 MHz resonator", tip: "A tiny clock that ticks 16 million times a second and sets the chip's pace." },
    { id: "leds", name: "Status LEDs", tip: "Four tiny lights: power, L (pin D13), and TX/RX that flicker when data travels over USB." },
    { id: "headers", name: "Pin headers", tip: "Two rows of pins underneath, spaced to fit a breadboard. Push the Nano in so it straddles the middle gap." },
    { id: "icsp", name: "ICSP pads", tip: "Six holes for loading a bootloader onto the chip with a programmer. Most people never use them." },
  ],
};
