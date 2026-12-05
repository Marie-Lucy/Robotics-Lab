import type { BoardId, BoardSpec, Pin } from "./types";
import { MEGA } from "./specs/mega";
import { NANO } from "./specs/nano";
import { PI4 } from "./specs/pi4";
import { PICO } from "./specs/pico";
import { ESP32 } from "./specs/esp32";
import { ESP8266 } from "./specs/esp8266";
import { MICROBIT } from "./specs/microbit";

/**
 * Board specs. Every number here is checked against a source listed in
 * VERIFY.md. Anything not yet confirmed is flagged there, not guessed.
 */

/* ------------------------------------------------------------------ */
/* Arduino Uno R3                                                       */
/* ------------------------------------------------------------------ */
/*
 * Header pad positions come from the KiCad library footprint
 * Arduino_UNO_R3 (Module.pretty), converted to a lower-left origin:
 *   X = x_kicad + 27.94,  Y = y_kicad + 2.54.
 * Pad-to-name mapping comes from the KiCad symbol MCU_Module:Arduino_UNO_R3.
 * Pin roles come from ArduinoCore-avr variants/standard/pins_arduino.h.
 */

const B = 2.54; // bottom header row
const T = 50.8; // top header row

const unoPins: Pin[] = [
  // ---- bottom edge: power header (pads 1–8) ----
  {
    id: "NC",
    name: "NC",
    silk: "",
    x: 27.94,
    y: B,
    groups: ["other"],
    tip: "NC: not connected. This spot is reserved, so nothing is wired to it.",
  },
  {
    id: "IOREF",
    name: "IOREF",
    silk: "IOREF",
    x: 30.48,
    y: B,
    groups: ["power"],
    tip: "IOREF: tells add-on boards (shields) which logic voltage this board uses. On the Uno it is 5 V.",
  },
  {
    id: "RESET",
    name: "RESET",
    silk: "RESET",
    x: 33.02,
    y: B,
    groups: ["other"],
    tip: "RESET: connect this to GND for a moment and the board restarts your program, just like pressing the reset button.",
  },
  {
    id: "3V3",
    name: "3.3V",
    silk: "3.3V",
    x: 35.56,
    y: B,
    groups: ["power"],
    tip: "3.3V: a steady 3.3 volt supply made by a small regulator on the board. Use it for sensors that need 3.3 V. It can give 50 mA at most.",
  },
  {
    id: "5V",
    name: "5V",
    silk: "5V",
    x: 38.1,
    y: B,
    groups: ["power"],
    tip: "5V: the board's main 5 volt supply. Use it to power small parts like sensors and LEDs.",
  },
  {
    id: "GND-1",
    name: "GND",
    silk: "GND",
    x: 40.64,
    y: B,
    groups: ["ground"],
    tip: "GND: ground, the 0 V side of every circuit. Current flows back to the board through here.",
  },
  {
    id: "GND-2",
    name: "GND",
    silk: "GND",
    x: 43.18,
    y: B,
    groups: ["ground"],
    tip: "GND: ground, the 0 V side of every circuit. Current flows back to the board through here.",
  },
  {
    id: "VIN",
    name: "VIN",
    silk: "Vin",
    x: 45.72,
    y: B,
    groups: ["power"],
    tip: "VIN: the raw input voltage, before the 5 V regulator. When you power the board from the barrel jack, that voltage appears here.",
  },
  // ---- bottom edge: analog header (pads 9–14) ----
  ...(["A0", "A1", "A2", "A3"] as const).map(
    (a, i): Pin => ({
      id: a,
      name: a,
      silk: a,
      x: 50.8 + i * 2.54,
      y: B,
      groups: ["analog", "gpio"],
      tip: `${a}: an analog input. It measures a voltage between 0 V and 5 V and turns it into a number from 0 to 1023. It can also be used as a normal digital pin (pin ${14 + i}).`,
    }),
  ),
  {
    id: "A4",
    name: "A4",
    silk: "A4",
    x: 60.96,
    y: B,
    groups: ["analog", "gpio", "comm"],
    roles: ["I2C SDA"],
    tip: "A4: an analog input (0–5 V becomes 0–1023). It is also SDA, the data line for I2C, a two-wire bus many sensors use.",
  },
  {
    id: "A5",
    name: "A5",
    silk: "A5",
    x: 63.5,
    y: B,
    groups: ["analog", "gpio", "comm"],
    roles: ["I2C SCL"],
    tip: "A5: an analog input (0–5 V becomes 0–1023). It is also SCL, the clock line for I2C.",
  },
  // ---- top edge: digital header D0–D7 (pads 15–22) ----
  {
    id: "D0",
    name: "D0",
    silk: "RX◀0",
    x: 63.5,
    y: T,
    groups: ["gpio", "comm"],
    roles: ["UART RX"],
    tip: "D0 (RX): a digital GPIO pin that also receives serial data. The USB connection uses it, so leave it free while uploading.",
  },
  {
    id: "D1",
    name: "D1",
    silk: "TX▶1",
    x: 60.96,
    y: T,
    groups: ["gpio", "comm"],
    roles: ["UART TX"],
    tip: "D1 (TX): a digital GPIO pin that also sends serial data. The USB connection uses it, so leave it free while uploading.",
  },
  {
    id: "D2",
    name: "D2",
    silk: "2",
    x: 58.42,
    y: T,
    groups: ["gpio"],
    roles: ["Interrupt 0"],
    tip: "D2: a digital GPIO pin. It can be ON (5 V) or OFF (0 V), or read a button. It can also trigger an interrupt the instant its signal changes.",
  },
  {
    id: "D3",
    name: "D3",
    silk: "~3",
    x: 55.88,
    y: T,
    groups: ["gpio"],
    roles: ["PWM", "Interrupt 1"],
    tip: "D3: a digital GPIO pin with PWM (the ~ mark). PWM switches it on and off very fast, so you can dim an LED. It can also trigger an interrupt.",
  },
  {
    id: "D4",
    name: "D4",
    silk: "4",
    x: 53.34,
    y: T,
    groups: ["gpio"],
    tip: "D4: a digital GPIO pin. It can be ON (5 V) or OFF (0 V), or read whether something is on or off.",
  },
  {
    id: "D5",
    name: "D5",
    silk: "~5",
    x: 50.8,
    y: T,
    groups: ["gpio"],
    roles: ["PWM"],
    tip: "D5: a digital GPIO pin with PWM (the ~ mark), so it can dim an LED or set a motor's speed.",
  },
  {
    id: "D6",
    name: "D6",
    silk: "~6",
    x: 48.26,
    y: T,
    groups: ["gpio"],
    roles: ["PWM"],
    tip: "D6: a digital GPIO pin with PWM (the ~ mark), so it can dim an LED or set a motor's speed.",
  },
  {
    id: "D7",
    name: "D7",
    silk: "7",
    x: 45.72,
    y: T,
    groups: ["gpio"],
    tip: "D7: a digital GPIO pin. It can be ON (5 V) or OFF (0 V), or read whether something is on or off.",
  },
  // ---- top edge: D8–D13, GND, AREF, SDA, SCL (pads 23–32) ----
  {
    id: "D8",
    name: "D8",
    silk: "8",
    x: 41.66,
    y: T,
    groups: ["gpio"],
    tip: "D8: a digital GPIO pin. Notice the wider gap next to it: the two digital headers are 0.16 inch apart, not 0.1 inch.",
  },
  {
    id: "D9",
    name: "D9",
    silk: "~9",
    x: 39.12,
    y: T,
    groups: ["gpio"],
    roles: ["PWM"],
    tip: "D9: a digital GPIO pin with PWM (the ~ mark). Servo motors are often wired here.",
  },
  {
    id: "D10",
    name: "D10",
    silk: "~10",
    x: 36.58,
    y: T,
    groups: ["gpio", "comm"],
    roles: ["PWM", "SPI SS"],
    tip: "D10: a digital GPIO pin with PWM. It is also SS, the chip-select line for SPI, a fast bus for things like SD cards.",
  },
  {
    id: "D11",
    name: "D11",
    silk: "~11",
    x: 34.04,
    y: T,
    groups: ["gpio", "comm"],
    roles: ["PWM", "SPI MOSI"],
    tip: "D11: a digital GPIO pin with PWM. It is also MOSI, the line that sends data out on the SPI bus.",
  },
  {
    id: "D12",
    name: "D12",
    silk: "12",
    x: 31.5,
    y: T,
    groups: ["gpio", "comm"],
    roles: ["SPI MISO"],
    tip: "D12: a digital GPIO pin. It is also MISO, the line that brings data in on the SPI bus.",
  },
  {
    id: "D13",
    name: "D13",
    silk: "13",
    x: 28.96,
    y: T,
    groups: ["gpio", "comm"],
    roles: ["Built-in LED", "SPI SCK"],
    tip: "D13: a digital GPIO pin. It can be ON (5 V) or OFF (0 V). The built-in LED (marked L) is wired here. It is also SCK, the SPI clock.",
  },
  {
    id: "GND-3",
    name: "GND",
    silk: "GND",
    x: 26.42,
    y: T,
    groups: ["ground"],
    tip: "GND: ground, the 0 V side of every circuit. Handy for wiring an LED next to D13.",
  },
  {
    id: "AREF",
    name: "AREF",
    silk: "AREF",
    x: 23.88,
    y: T,
    groups: ["analog"],
    tip: "AREF: analog reference. You can feed it a voltage to set the top of the analog range. Most projects leave it empty.",
  },
  {
    id: "SDA",
    name: "SDA",
    silk: "",
    x: 21.34,
    y: T,
    groups: ["comm"],
    roles: ["I2C SDA"],
    tip: "SDA: the I2C data line. It is wired to the same signal as A4, so you can use either spot.",
  },
  {
    id: "SCL",
    name: "SCL",
    silk: "",
    x: 18.8,
    y: T,
    groups: ["comm"],
    roles: ["I2C SCL"],
    tip: "SCL: the I2C clock line. It is wired to the same signal as A5, so you can use either spot.",
  },
];

export const UNO: BoardSpec = {
  id: "uno",
  name: "Arduino Uno R3",
  short: "Uno R3",
  kind: "Microcontroller",
  chip: "ATmega328P",
  clock: "16 MHz",
  logicVoltage: "5 V",
  counts: [
    { label: "Digital I/O", value: "14" },
    { label: "PWM", value: "6" },
    { label: "Analog inputs", value: "6" },
  ],
  memory: [
    { label: "Flash", value: "32 KB (0.5 KB used by the bootloader)" },
    { label: "SRAM", value: "2 KB" },
    { label: "EEPROM", value: "1 KB" },
  ],
  goodFor:
    "Your first circuits: blinking LEDs, reading buttons and sensors, driving servos. It runs at 5 V, so it is forgiving with lots of beginner parts.",
  explainer:
    "A microcontroller: one small chip that runs a single program the moment it gets power. No operating system, no screen.",
  gpioNote: "The Uno has 20: D0 to D13, plus A0 to A5, which also work as digital pins.",
  size: { w: 68.58, h: 53.34 },
  pins: unoPins,
  parts: [
    {
      id: "mcu",
      name: "ATmega328P microcontroller",
      tip: "The brain. Your program lives in its 32 KB of flash memory, and it controls every pin on the headers.",
    },
    {
      id: "usb-serial",
      name: "ATmega16U2 USB chip",
      tip: "Translates between USB and serial, so your computer can upload programs and read Serial messages.",
    },
    {
      id: "crystal",
      name: "16 MHz crystal",
      tip: "A tiny quartz crystal that ticks 16 million times a second. It keeps the USB chip's timing exact.",
    },
    {
      id: "resonator",
      name: "16 MHz resonator",
      tip: "The heartbeat of the main chip: it sets the 16 MHz clock your program runs on.",
    },
    {
      id: "usb",
      name: "USB-B connector",
      tip: "Plug in a USB cable here. It powers the board with 5 V and carries your uploaded programs.",
    },
    {
      id: "jack",
      name: "DC barrel jack",
      tip: "Power input for a wall adapter or battery pack, so the board can run without a computer.",
    },
    {
      id: "reg5",
      name: "5 V voltage regulator",
      tip: "Takes the higher voltage from the barrel jack and turns it into a steady 5 V for the board.",
    },
    {
      id: "reg33",
      name: "3.3 V regulator",
      tip: "Makes the 3.3 V supply for the 3.3V pin, for parts that can't take 5 V.",
    },
    {
      id: "caps",
      name: "Filter capacitors",
      tip: "Small energy tanks. They smooth out the supply voltage so the chips get clean, steady power.",
    },
    {
      id: "reset",
      name: "Reset button",
      tip: "Press it to restart your program from the beginning.",
    },
    {
      id: "icsp",
      name: "ICSP header",
      tip: "In-circuit serial programming: six pins for loading a program or bootloader straight onto the main chip with a programmer.",
    },
    {
      id: "icsp-usb",
      name: "ICSP header for the USB chip",
      tip: "Six pins for reprogramming the ATmega16U2 USB chip. You will almost never need it.",
    },
    {
      id: "led-on",
      name: "ON LED",
      tip: "The power light. It is on whenever the board has power.",
    },
    {
      id: "led-l",
      name: "L LED",
      tip: "The built-in LED, wired to pin D13. The classic first program, Blink, flashes this one.",
    },
    {
      id: "led-txrx",
      name: "TX and RX LEDs",
      tip: "They flicker when data travels over USB: TX when the board sends, RX when it receives.",
    },
    {
      id: "header-digital",
      name: "Digital header",
      tip: "Female header for digital pins D0 to D13. Push jumper wires straight in.",
    },
    {
      id: "header-power",
      name: "Power header",
      tip: "Female header with the power pins: 3.3V, 5V, GND and VIN.",
    },
    {
      id: "header-analog",
      name: "Analog header",
      tip: "Female header for analog inputs A0 to A5.",
    },
  ],
};

export const BOARDS: Record<BoardId, BoardSpec> = {
  uno: UNO,
  mega: MEGA,
  nano: NANO,
  pi4: PI4,
  pico: PICO,
  esp32: ESP32,
  esp8266: ESP8266,
  microbit: MICROBIT,
};

/** Carousel order. */
export const BOARD_ORDER: BoardId[] = ["uno", "mega", "nano", "pi4", "pico", "esp32", "esp8266", "microbit"];

export { MEGA, NANO, PI4, PICO, ESP32, ESP8266, MICROBIT };
