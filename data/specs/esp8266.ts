import type { BoardSpec, Pin } from "../types";
import { EXPLAIN_MCU, pin, tipGnd } from "./tips";

/*
 * NodeMCU DevKit V1.0 (ESP8266, ESP-12E module), lying with micro-USB on the left
 * and the module's antenna end on the right.
 * Pin map: nodemcu/nodemcu-devkit-v1.0 Documents/NODEMCU_DEVKIT_V1.0_PINMAP.png.
 * D-number → GPIO: esp8266/Arduino variants/nodemcu/pins_arduino.h
 *   (D0 16, D1 5, D2 4, D3 0, D4 2, D5 14, D6 12, D7 13, D8 15, RX 3, TX 1;
 *    LED_BUILTIN 2, LED_BUILTIN_AUX 16).
 * Board outline (49 × 26 mm) and the 22.86 mm row spacing are not from a drawing: VERIFY.md.
 * Pin 1 of both rows is at the antenna end.
 */

const TOPY = 24.43;
const BOTY = 1.57;
const px = (k: number) => 42.28 - (k - 1) * 2.54;
const V = "3.3 V";
const FLASH = "It is wired to the module's flash memory, so leave it unconnected.";

const gnd = (id: string, x: number, y: number) => pin(id, x, y, ["ground"], tipGnd(), { name: "GND" });
const v33 = (id: string, x: number, y: number) =>
  pin(id, x, y, ["power"], "3V3: the 3.3 V supply from the board's regulator, for sensors and small parts.", { name: "3V3" });

function d(n: number, gpio: number, x: number, y: number, roles: string[], extra: string, groups: Pin["groups"] = ["gpio"]): Pin {
  const id = `D${n}`;
  return pin(id, x, y, groups, `${id} (GPIO${gpio}): a GPIO pin. It can be ON (${V}) or OFF (0 V).${extra ? " " + extra : ""}`, { roles });
}

const PWM_NOTE = "It can make software PWM to dim LEDs.";

// top row: left column of the official pin map (A0 … Vin)
const topRow: Pin[] = [
  pin("A0", px(1), TOPY, ["analog"], "A0: the only analog input. It reads about 0 to 3.2 V as a number from 0 to 1023. A divider on this board (220 kΩ and 100 kΩ) scales it down for the chip's 0 to 1 V input.", {
    roles: ["ADC0"],
  }),
  pin("RSV-1", px(2), TOPY, ["other"], "RSV: reserved. Nothing to connect here.", { name: "RSV" }),
  pin("RSV-2", px(3), TOPY, ["other"], "RSV: reserved. Nothing to connect here.", { name: "RSV" }),
  pin("SD3", px(4), TOPY, ["other"], `SD3 (GPIO10): ${FLASH}`, { roles: ["Flash"] }),
  pin("SD2", px(5), TOPY, ["other"], `SD2 (GPIO9): ${FLASH}`, { roles: ["Flash"] }),
  pin("SD1", px(6), TOPY, ["other"], `SD1: ${FLASH}`, { roles: ["Flash"] }),
  pin("CMD", px(7), TOPY, ["other"], `CMD: ${FLASH}`, { roles: ["Flash"] }),
  pin("SD0", px(8), TOPY, ["other"], `SD0: ${FLASH}`, { roles: ["Flash"] }),
  pin("CLK", px(9), TOPY, ["other"], `CLK: ${FLASH}`, { roles: ["Flash"] }),
  gnd("GND-1", px(10), TOPY),
  v33("3V3-1", px(11), TOPY),
  pin("EN", px(12), TOPY, ["other"], "EN: enable. Pull it to GND and the ESP8266 switches off."),
  pin("RST", px(13), TOPY, ["other"], "RST: connect it to GND for a moment to restart the board, like the RST button."),
  gnd("GND-2", px(14), TOPY),
  pin("VIN", px(15), TOPY, ["power"], "Vin: feed 5 V here to run the board without USB. The regulator turns it into 3.3 V.", { silk: "Vin" }),
];

// bottom row: right column of the official pin map (D0 … 3V3)
const botRow: Pin[] = [
  d(0, 16, px(1), BOTY, ["Wake"], "It is simpler than the others: no PWM or interrupts, but it can wake the chip from deep sleep."),
  d(1, 5, px(2), BOTY, ["PWM", "I2C SCL"], "It is the usual I2C clock (SCL) pin.", ["gpio", "comm"]),
  d(2, 4, px(3), BOTY, ["PWM", "I2C SDA"], "It is the usual I2C data (SDA) pin.", ["gpio", "comm"]),
  d(3, 0, px(4), BOTY, ["PWM", "FLASH button"], "The FLASH button is wired here. Holding it LOW at power-up starts upload mode."),
  d(4, 2, px(5), BOTY, ["PWM", "Built-in LED"], "The blue LED on the module is wired here. It lights when the pin is LOW. Keep it HIGH at power-up."),
  v33("3V3-2", px(6), BOTY),
  gnd("GND-3", px(7), BOTY),
  d(5, 14, px(8), BOTY, ["PWM", "SPI SCK"], `It is also SCK for the SPI bus. ${PWM_NOTE}`, ["gpio", "comm"]),
  d(6, 12, px(9), BOTY, ["PWM", "SPI MISO"], `It is also MISO for the SPI bus. ${PWM_NOTE}`, ["gpio", "comm"]),
  d(7, 13, px(10), BOTY, ["PWM", "SPI MOSI"], `It is also MOSI for the SPI bus. ${PWM_NOTE}`, ["gpio", "comm"]),
  d(8, 15, px(11), BOTY, ["PWM", "SPI CS"], "It must be LOW at power-up, so don't pull it high. It is also CS for the SPI bus.", ["gpio", "comm"]),
  pin("RX", px(12), BOTY, ["gpio", "comm"], "RX (GPIO3): the serial receive line used by USB. Leave it free while uploading.", { roles: ["UART RX"] }),
  pin("TX", px(13), BOTY, ["gpio", "comm"], "TX (GPIO1): the serial transmit line used by USB. Leave it free while uploading.", { roles: ["UART TX"] }),
  gnd("GND-4", px(14), BOTY),
  v33("3V3-3", px(15), BOTY),
];

export const ESP8266: BoardSpec = {
  id: "esp8266",
  name: "NodeMCU ESP8266 (DevKit V1.0)",
  short: "NodeMCU",
  kind: "Microcontroller",
  chip: "ESP8266EX (in an ESP-12E module), Tensilica L106",
  clock: "80 MHz (160 MHz option)",
  logicVoltage: "3.3 V",
  counts: [
    { label: "Header pins", value: "30" },
    { label: "Digital I/O", value: "11" },
    { label: "Analog inputs", value: "1" },
  ],
  memory: [
    { label: "Flash", value: "4 MB (ESP-12E)" },
    { label: "RAM", value: "About 50 KB free for your program (with Wi-Fi on)" },
    { label: "Wireless", value: "Wi-Fi 802.11 b/g/n" },
  ],
  goodFor:
    "Cheap Wi-Fi gadgets: a sensor that posts to the web, a smart plug, a little web server. Program it with Arduino or MicroPython.",
  explainer: EXPLAIN_MCU + " This one also has Wi-Fi.",
  gpioNote: "Use D0 to D8, plus RX and TX when you are not uploading. D3, D4 and D8 affect start-up, so check before wiring buttons to them.",
  size: { w: 49, h: 26 },
  pins: [...topRow, ...botRow],
  parts: [
    { id: "module", name: "ESP-12E Wi-Fi module", tip: "The ESP8266 chip, 4 MB of flash and a crystal under a metal shield. The zig-zag copper is the Wi-Fi antenna." },
    { id: "usb", name: "Micro-USB port", tip: "Power the board and upload programs from your computer." },
    { id: "usb-serial", name: "USB-to-serial chip", tip: "Lets your computer talk to the ESP8266 over USB." },
    { id: "reg", name: "3.3 V regulator", tip: "Turns 5 V from USB or Vin into the 3.3 V the ESP8266 needs." },
    { id: "rst", name: "RST button", tip: "Restarts the board." },
    { id: "flash-btn", name: "FLASH button", tip: "Wired to D3 (GPIO0). Hold it while resetting to start upload mode, or read it as a button in your code." },
    { id: "led", name: "Built-in LEDs", tip: "A blue LED on the module (D4, GPIO2) and one on the board (D0, GPIO16). Both light when their pin is LOW." },
    { id: "headers", name: "Pin headers", tip: "Two rows of 15 pins underneath, spaced to fit a breadboard." },
  ],
};
