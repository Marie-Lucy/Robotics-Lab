import type { BoardSpec, Pin } from "../types";
import { EXPLAIN_MCU, pin, tipGnd } from "./tips";

/*
 * Espressif ESP32-DevKitC V4 (ESP32-WROOM-32E), lying with micro-USB on the left
 * and the module's antenna overhanging on the right.
 * Header tables J2 / J3: espressif/esp-dev-kits docs/en/esp32-devkitc/user_guide.rst.
 * PCB 48.26 × 27.94 mm, 54.30 mm including the 6.04 mm module overhang: dimensions drawing in the
 * same docs. Header rows 25.40 mm apart, last pin 1.29 mm from the USB end: same drawing.
 * Pin 1 of both headers is at the antenna end. J2 is the top row here.
 */

const J2Y = 26.67;
const J3Y = 1.27;
const px = (k: number) => 47.01 - (k - 1) * 2.54;
const V = "3.3 V";
const FLASH = "It is wired to the module's flash memory chip, so leave it unconnected or the board may crash.";

type Def = [name: string, gpio: number | null, fns: string];

const J2: Def[] = [
  ["3V3", null, "P"],
  ["EN", null, "EN"],
  ["VP", 36, "ADC1_CH0"],
  ["VN", 39, "ADC1_CH3"],
  ["IO34", 34, "ADC1_CH6"],
  ["IO35", 35, "ADC1_CH7"],
  ["IO32", 32, "ADC1_CH4 TOUCH9"],
  ["IO33", 33, "ADC1_CH5 TOUCH8"],
  ["IO25", 25, "ADC2_CH8 DAC1"],
  ["IO26", 26, "ADC2_CH9 DAC2"],
  ["IO27", 27, "ADC2_CH7 TOUCH7"],
  ["IO14", 14, "ADC2_CH6 TOUCH6"],
  ["IO12", 12, "ADC2_CH5 TOUCH5 STRAP"],
  ["GND", null, "G"],
  ["IO13", 13, "ADC2_CH4 TOUCH4"],
  ["D2", 9, "FLASH"],
  ["D3", 10, "FLASH"],
  ["CMD", 11, "FLASH"],
  ["5V", null, "P5"],
];

const J3: Def[] = [
  ["GND", null, "G"],
  ["IO23", 23, "SPI MOSI"],
  ["IO22", 22, "I2C SCL"],
  ["TX", 1, "UART TX"],
  ["RX", 3, "UART RX"],
  ["IO21", 21, "I2C SDA"],
  ["GND", null, "G"],
  ["IO19", 19, "SPI MISO"],
  ["IO18", 18, "SPI SCK"],
  ["IO5", 5, "SPI SS STRAP"],
  ["IO17", 17, ""],
  ["IO16", 16, ""],
  ["IO4", 4, "ADC2_CH0 TOUCH0"],
  ["IO0", 0, "ADC2_CH1 TOUCH1 BOOT"],
  ["IO2", 2, "ADC2_CH2 TOUCH2 STRAP"],
  ["IO15", 15, "ADC2_CH3 TOUCH3 STRAP"],
  ["D1", 8, "FLASH"],
  ["D0", 7, "FLASH"],
  ["CLK", 6, "FLASH"],
];

function make(def: Def, k: number, y: number, header: string): Pin {
  const [name, gpio, fns] = def;
  const id = `${header}-${k}`;
  const x = px(k);
  if (fns === "G") return pin(id, x, y, ["ground"], tipGnd(), { name: "GND" });
  if (fns === "P")
    return pin(id, x, y, ["power"], "3V3: the 3.3 V supply from the board's regulator. Power sensors from here, or feed 3.3 V in to run the board.", {
      name: "3V3",
    });
  if (fns === "P5")
    return pin(id, x, y, ["power"], "5V: connected to USB power. You can also feed 5 V in here to run the board without USB.", { name: "5V" });
  if (name === "EN")
    return pin(id, x, y, ["other"], "EN: enable. Pull it to GND and the ESP32 resets. It is the same as pressing the EN button.", { name: "EN" });

  const label = `GPIO${gpio}`;
  if (fns === "FLASH")
    return pin(id, x, y, ["other"], `${name} (${label}): ${FLASH}`, { name, roles: ["Flash, do not use"] });

  const roles: string[] = [];
  const groups: Pin["groups"] = [];
  const notes: string[] = [];
  const inputOnly = gpio! >= 34;
  if (inputOnly) notes.push("It can only read: it cannot switch anything on.");
  groups.push("gpio");

  const adc = fns.match(/ADC(\d)_CH(\d)/);
  if (adc) {
    groups.push("analog");
    roles.push(`ADC${adc[1]}`);
    notes.push(
      `It is also an analog input: a higher voltage gives a bigger number, from 0 up to 4095. Readings are reliable from about 0.15 V to 2.45 V; outside that range they bunch up near 0 or 4095.${adc[1] === "2" ? " ADC2 pins cannot read analog while Wi-Fi is on." : ""}`,
    );
  }
  const touch = fns.match(/TOUCH(\d)/);
  if (touch) {
    roles.push(`Touch T${touch[1]}`);
    notes.push("It can sense a finger touch, so a bit of foil becomes a button.");
  }
  const dac = fns.match(/DAC(\d)/);
  if (dac) {
    roles.push(`DAC${dac[1]}`);
    notes.push("It can also output a real in-between voltage (DAC), not just ON or OFF.");
  }
  for (const c of ["UART TX", "UART RX", "I2C SDA", "I2C SCL", "SPI MOSI", "SPI MISO", "SPI SCK", "SPI SS"]) {
    if (fns.includes(c)) {
      roles.push(c);
      if (!groups.includes("comm")) groups.push("comm");
    }
  }
  if (fns.includes("UART")) notes.push("It carries the USB serial link, so leave it free while uploading.");
  else if (fns.includes("I2C")) notes.push(`It is the default I2C ${fns.includes("SDA") ? "data (SDA)" : "clock (SCL)"} pin.`);
  else if (fns.includes("SPI")) notes.push("It is a default pin for the SPI bus.");
  if (fns.includes("BOOT")) notes.push("Holding it LOW at power-up (the BOOT button) puts the board into upload mode.");
  else if (fns.includes("STRAP")) notes.push("It is a strapping pin, read at power-up, so avoid pulling it up or down at boot.");
  if (!inputOnly) roles.unshift("PWM");

  const head = inputOnly
    ? `${name} (${label}): a GPIO input pin.`
    : `${name} (${label}): a GPIO pin. It can be ON (${V}) or OFF (0 V).`;
  return pin(id, x, y, groups, `${head} ${notes.join(" ")}`.trim(), { name, roles });
}

const pins: Pin[] = [...J2.map((d, i) => make(d, i + 1, J2Y, "J2")), ...J3.map((d, i) => make(d, i + 1, J3Y, "J3"))];

export const ESP32: BoardSpec = {
  id: "esp32",
  name: "ESP32-DevKitC V4",
  short: "ESP32",
  kind: "Microcontroller",
  chip: "ESP32 (in an ESP32-WROOM-32E module), 2 × Xtensa LX6",
  clock: "Up to 240 MHz",
  logicVoltage: "3.3 V",
  counts: [
    { label: "Header pins", value: "38" },
    { label: "Analog inputs", value: "16" },
    { label: "Touch pins", value: "10" },
  ],
  memory: [
    { label: "Flash", value: "4 MB (module, typical)" },
    { label: "SRAM", value: "520 KB" },
    { label: "Wireless", value: "Wi-Fi 802.11 b/g/n, Bluetooth 4.2 + BLE" },
  ],
  goodFor:
    "Projects that talk to the internet or your phone: weather stations, smart lights, remote-controlled robots. Program it with Arduino or MicroPython.",
  explainer: EXPLAIN_MCU + " This one also has Wi-Fi and Bluetooth built in.",
  gpioNote:
    "Most labelled IO pins are GPIO. IO34, IO35, VP and VN can only read. Skip D0–D3, CMD and CLK: they belong to the flash chip.",
  size: { w: 48.26, h: 27.94 },
  pins,
  parts: [
    { id: "module", name: "ESP32-WROOM-32E module", tip: "The ESP32 chip, its flash memory and a crystal, all sealed under a metal shield. The squiggly copper at the end is the Wi-Fi antenna." },
    { id: "antenna", name: "PCB antenna", tip: "This zig-zag copper trace is the Wi-Fi and Bluetooth antenna. Keep metal away from it for the best signal." },
    { id: "usb", name: "Micro-USB port", tip: "Power the board and upload programs from your computer through here." },
    { id: "usb-serial", name: "USB-to-serial chip", tip: "Lets your computer talk to the ESP32 over USB." },
    { id: "reg", name: "3.3 V regulator", tip: "Turns 5 V from USB into the 3.3 V the ESP32 needs." },
    { id: "en", name: "EN button", tip: "Restarts the ESP32." },
    { id: "boot", name: "BOOT button", tip: "Hold it, then tap EN, to put the ESP32 into upload mode if uploading gets stuck." },
    { id: "led-power", name: "Power LED", tip: "Lights up when the board has power. There is no user LED on this board." },
    { id: "headers", name: "Pin headers", tip: "Two rows of 19 pins underneath. The board is wide, so on one breadboard it covers one row of holes." },
  ],
};
