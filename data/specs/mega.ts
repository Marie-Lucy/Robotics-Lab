import type { BoardSpec, Pin } from "../types";
import { EXPLAIN_MCU, PWM_NOTE, pin, tip3v3, tip5v, tipAnalog, tipGnd, tipGpio } from "./tips";

/*
 * Arduino Mega 2560 R3.
 * Header pad positions: KiCad footprint Arduino_Mega2560_R3_Shield
 * (Alarm-Siren/arduino-kicad-library), converted to a lower-left origin: X = x, Y = -y.
 * Pin roles: ArduinoCore-avr variants/mega/pins_arduino.h
 *   PWM on 2–13 and 44–46, SPI 50 MISO / 51 MOSI / 52 SCK / 53 SS,
 *   I2C SDA 20 / SCL 21, LED_BUILTIN 13, analog A0–A15 = digital 54–69.
 * Memory: ArduinoCore-avr boards.txt (atmega2560, maximum_size 253952, data 8192).
 */

const B = 2.54;
const T = 50.8;
const V = "5 V";

const SERIAL: Record<number, [string, string]> = {
  0: ["RX0", "Serial (USB) receive"],
  1: ["TX0", "Serial (USB) transmit"],
  14: ["TX3", "Serial3 transmit"],
  15: ["RX3", "Serial3 receive"],
  16: ["TX2", "Serial2 transmit"],
  17: ["RX2", "Serial2 receive"],
  18: ["TX1", "Serial1 transmit"],
  19: ["RX1", "Serial1 receive"],
};
const SPI: Record<number, string> = { 50: "MISO", 51: "MOSI", 52: "SCK", 53: "SS" };
const INTERRUPT = new Set([2, 3, 18, 19, 20, 21]);
const isPwm = (n: number) => (n >= 2 && n <= 13) || (n >= 44 && n <= 46);

function digital(n: number, x: number, y: number): Pin {
  const id = `D${n}`;
  const roles: string[] = [];
  const groups: Pin["groups"] = ["gpio"];
  const extra: string[] = [];
  if (isPwm(n)) {
    roles.push("PWM");
    extra.push(PWM_NOTE);
  }
  if (SERIAL[n]) {
    roles.push(SERIAL[n][0]);
    groups.push("comm");
    extra.push(`It is also ${SERIAL[n][0]}, the ${SERIAL[n][1]} line. The Mega has four serial ports in total.`);
  }
  if (SPI[n]) {
    roles.push(`SPI ${SPI[n]}`);
    groups.push("comm");
    extra.push(`It is also ${SPI[n]} for the SPI bus, a fast link to SD cards and displays.`);
  }
  if (n === 20) {
    roles.push("I2C SDA");
    groups.push("comm");
    extra.push("It is also SDA, the data line of the I2C bus that many sensors share.");
  }
  if (n === 21) {
    roles.push("I2C SCL");
    groups.push("comm");
    extra.push("It is also SCL, the clock line of the I2C bus.");
  }
  if (INTERRUPT.has(n)) roles.push("Interrupt");
  if (n === 13) {
    roles.push("Built-in LED");
    extra.push("The built-in L LED is wired here.");
  }
  const silk = SERIAL[n] ? `${SERIAL[n][0]} ${n}` : n === 20 ? "SDA 20" : n === 21 ? "SCL 21" : isPwm(n) && n <= 13 ? `~${n}` : `${n}`;
  return pin(id, x, y, groups, tipGpio(id, V, extra.join(" ")), { roles, silk });
}

const pins: Pin[] = [
  // ---- bottom edge: power header ----
  pin("NC", 27.94, B, ["other"], "NC: not connected. This spot is reserved, so nothing is wired to it.", { silk: "" }),
  pin("IOREF", 30.48, B, ["power"], "IOREF: tells add-on boards (shields) which logic voltage this board uses. On the Mega it is 5 V."),
  pin("RESET", 33.02, B, ["other"], "RESET: connect this to GND for a moment and the board restarts your program, like pressing the reset button."),
  pin("3V3", 35.56, B, ["power"], tip3v3("3.3V", "It can only give a small current."), { name: "3.3V" }),
  pin("5V", 38.1, B, ["power"], tip5v()),
  pin("GND-1", 40.64, B, ["ground"], tipGnd(), { name: "GND" }),
  pin("GND-2", 43.18, B, ["ground"], tipGnd(), { name: "GND" }),
  pin("VIN", 45.72, B, ["power"], "VIN: the raw input voltage, before the 5 V regulator. Power from the barrel jack shows up here.", { silk: "Vin" }),
  // ---- bottom edge: 16 analog inputs ----
  ...Array.from({ length: 16 }, (_, i) =>
    pin(
      `A${i}`,
      i < 8 ? 50.8 + i * 2.54 : 73.66 + (i - 8) * 2.54,
      B,
      ["analog", "gpio"],
      tipAnalog(`A${i}`, "0 V and 5 V", "1023", `It also works as a normal digital pin (pin ${54 + i}).`),
    ),
  ),
  // ---- top edge: I2C, AREF, GND, D13–D8 (shield-compatible) ----
  pin("SCL", 18.796, T, ["comm"], "SCL: the I2C clock line, the same signal as pin 21. It sits here so Uno shields find it.", { silk: "SCL", roles: ["I2C SCL"] }),
  pin("SDA", 21.336, T, ["comm"], "SDA: the I2C data line, the same signal as pin 20. It sits here so Uno shields find it.", { silk: "SDA", roles: ["I2C SDA"] }),
  pin("AREF", 23.876, T, ["other"], "AREF: analog reference. Feed a voltage here to change the top of the analog range. Most projects leave it empty."),
  pin("GND-3", 26.416, T, ["ground"], tipGnd(), { name: "GND" }),
  ...[13, 12, 11, 10, 9, 8].map((n, i) => digital(n, 28.956 + i * 2.54, T)),
  ...[7, 6, 5, 4, 3, 2, 1, 0].map((n, i) => digital(n, 45.72 + i * 2.54, T)),
  ...[14, 15, 16, 17, 18, 19, 20, 21].map((n, i) => digital(n, 68.58 + i * 2.54, T)),
  // ---- right end: double header, D22–D53 ----
  pin("5V-2", 93.98, T, ["power"], tip5v(), { name: "5V" }),
  pin("5V-3", 96.52, T, ["power"], tip5v(), { name: "5V" }),
  ...Array.from({ length: 32 }, (_, k) => digital(22 + k, k % 2 === 0 ? 93.98 : 96.52, 48.26 - Math.floor(k / 2) * 2.54)),
  pin("GND-4", 93.98, 7.62, ["ground"], tipGnd(), { name: "GND" }),
  pin("GND-5", 96.52, 7.62, ["ground"], tipGnd(), { name: "GND" }),
];

export const MEGA: BoardSpec = {
  id: "mega",
  name: "Arduino Mega 2560 R3",
  short: "Mega 2560",
  kind: "Microcontroller",
  chip: "ATmega2560",
  clock: "16 MHz",
  logicVoltage: "5 V",
  counts: [
    { label: "Digital I/O", value: "54" },
    { label: "PWM", value: "15" },
    { label: "Analog inputs", value: "16" },
  ],
  memory: [
    { label: "Flash", value: "256 KB (8 KB used by the bootloader)" },
    { label: "SRAM", value: "8 KB" },
    { label: "EEPROM", value: "4 KB" },
  ],
  goodFor:
    "Big projects that run out of pins on an Uno: 3D printers, robots with many motors and sensors, LED walls. Same 5 V and the same code as the Uno.",
  explainer: EXPLAIN_MCU,
  gpioNote: "The Mega has 70: D0 to D53, plus A0 to A15, which also work as digital pins.",
  size: { w: 101.6, h: 53.34 },
  pins,
  parts: [
    { id: "mcu", name: "ATmega2560 microcontroller", tip: "The brain of the board. It runs your program, and its 100 legs connect to all the pins. It sits at an angle to keep the wiring short." },
    { id: "usb-serial", name: "ATmega16U2 USB chip", tip: "Translates between USB and the serial port, so your computer can upload programs and chat with the board." },
    { id: "crystal", name: "16 MHz crystal", tip: "A tiny quartz clock that ticks 16 million times a second. It sets the pace for the USB chip." },
    { id: "usb", name: "USB-B port", tip: "Plug in a USB cable here to power the board and upload programs from your computer." },
    { id: "jack", name: "Barrel power jack", tip: "Plug in a 7–12 V power adapter or battery pack here to run the board without a computer." },
    { id: "reg5", name: "5 V regulator", tip: "Turns the barrel-jack voltage into a steady 5 V for the board." },
    { id: "caps", name: "Smoothing capacitors", tip: "Small tanks of charge that smooth out bumps in the power supply." },
    { id: "reset", name: "Reset button", tip: "Press it to restart your program from the beginning." },
    { id: "icsp", name: "ICSP header", tip: "Six pins for loading a program or bootloader straight onto the main chip with a programmer. It also carries the SPI bus." },
    { id: "icsp-usb", name: "ICSP header for the USB chip", tip: "Six pins for reprogramming the USB chip. You will almost never need it." },
    { id: "led-on", name: "ON LED", tip: "The power light. It is on whenever the board has power." },
    { id: "led-l", name: "L LED", tip: "The built-in LED, wired to pin 13. The classic Blink program flashes it." },
    { id: "led-txrx", name: "TX and RX LEDs", tip: "They flicker when data travels over USB: TX when the board sends, RX when it receives." },
    { id: "header-digital", name: "Digital headers", tip: "Female headers for digital pins D0 to D21. Push jumper wires straight in." },
    { id: "header-double", name: "Double header", tip: "Two rows of extra digital pins, D22 to D53, with 5 V at one end and GND at the other." },
    { id: "header-power", name: "Power header", tip: "Female header with the power pins: 3.3V, 5V, GND and VIN." },
    { id: "header-analog", name: "Analog headers", tip: "Female headers for the 16 analog inputs, A0 to A15." },
  ],
};
