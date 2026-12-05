import type { BoardSpec, Pin } from "../types";
import { pin, tipGnd } from "./tips";

/*
 * Raspberry Pi 4 Model B. Board 85 × 56 mm, lower-left origin with the
 * USB-C / HDMI edge at the bottom (y = 0) and the 40-pin header along the top.
 * Header pin functions: Pinout.xyz (src/en/template/pinout.yaml).
 * Header position: pin rows centred on the mounting-hole line y = 52.5 mm,
 * header centred at x = 32.5 mm (see VERIFY.md). Odd pins on the inner row.
 */

const pinX = (n: number) => 8.37 + Math.floor((n - 1) / 2) * 2.54;
const pinY = (n: number) => (n % 2 === 1 ? 51.23 : 53.77);
const V = "3.3 V";

type Def = { bcm?: number; kind: "3v3" | "5v" | "gnd" | "gpio"; fn?: string; comm?: string; roles?: string[] };

const DEFS: Record<number, Def> = {
  1: { kind: "3v3" },
  2: { kind: "5v" },
  3: { kind: "gpio", bcm: 2, comm: "SDA, the I2C data line that many sensors share", roles: ["I2C SDA"] },
  4: { kind: "5v" },
  5: { kind: "gpio", bcm: 3, comm: "SCL, the I2C clock line", roles: ["I2C SCL"] },
  6: { kind: "gnd" },
  7: { kind: "gpio", bcm: 4, roles: ["GPCLK0"] },
  8: { kind: "gpio", bcm: 14, comm: "TXD, the serial port's transmit line", roles: ["UART TX"] },
  9: { kind: "gnd" },
  10: { kind: "gpio", bcm: 15, comm: "RXD, the serial port's receive line", roles: ["UART RX"] },
  11: { kind: "gpio", bcm: 17 },
  12: { kind: "gpio", bcm: 18, roles: ["PWM0", "PCM CLK"], fn: "It can make hardware PWM, for dimming LEDs or driving servos." },
  13: { kind: "gpio", bcm: 27 },
  14: { kind: "gnd" },
  15: { kind: "gpio", bcm: 22 },
  16: { kind: "gpio", bcm: 23 },
  17: { kind: "3v3" },
  18: { kind: "gpio", bcm: 24 },
  19: { kind: "gpio", bcm: 10, comm: "MOSI for the SPI bus, a fast link to displays and chips", roles: ["SPI MOSI"] },
  20: { kind: "gnd" },
  21: { kind: "gpio", bcm: 9, comm: "MISO for the SPI bus", roles: ["SPI MISO"] },
  22: { kind: "gpio", bcm: 25 },
  23: { kind: "gpio", bcm: 11, comm: "SCLK, the SPI clock", roles: ["SPI SCLK"] },
  24: { kind: "gpio", bcm: 8, comm: "CE0, the SPI chip-select for the first device", roles: ["SPI CE0"] },
  25: { kind: "gnd" },
  26: { kind: "gpio", bcm: 7, comm: "CE1, the SPI chip-select for a second device", roles: ["SPI CE1"] },
  27: { kind: "gpio", bcm: 0, roles: ["ID_SD"], fn: "It is reserved for the ID chip on add-on boards (HATs), so leave it free." },
  28: { kind: "gpio", bcm: 1, roles: ["ID_SC"], fn: "It is reserved for the ID chip on add-on boards (HATs), so leave it free." },
  29: { kind: "gpio", bcm: 5 },
  30: { kind: "gnd" },
  31: { kind: "gpio", bcm: 6 },
  32: { kind: "gpio", bcm: 12, roles: ["PWM0"], fn: "It can make hardware PWM." },
  33: { kind: "gpio", bcm: 13, roles: ["PWM1"], fn: "It can make hardware PWM." },
  34: { kind: "gnd" },
  35: { kind: "gpio", bcm: 19, roles: ["PWM1", "PCM FS"] },
  36: { kind: "gpio", bcm: 16 },
  37: { kind: "gpio", bcm: 26 },
  38: { kind: "gpio", bcm: 20, roles: ["PCM DIN"] },
  39: { kind: "gnd" },
  40: { kind: "gpio", bcm: 21, roles: ["PCM DOUT"] },
};

function makePin(n: number): Pin {
  const d = DEFS[n];
  const x = pinX(n);
  const y = pinY(n);
  if (d.kind === "gnd") return pin(`P${n}`, x, y, ["ground"], tipGnd(`Pin ${n} (GND)`), { name: "GND" });
  if (d.kind === "3v3")
    return pin(`P${n}`, x, y, ["power"], `Pin ${n} (3.3V): a 3.3 volt supply for sensors and small parts. Never connect it straight to GND.`, {
      name: "3.3V",
    });
  if (d.kind === "5v")
    return pin(
      `P${n}`,
      x,
      y,
      ["power"],
      `Pin ${n} (5V): 5 volts straight from the power supply. Handy for 5 V parts, but never wire it to a GPIO pin: they only take 3.3 V.`,
      { name: "5V" },
    );
  const name = `GPIO${d.bcm}`;
  const extra = [d.comm ? `It is also ${d.comm}.` : "", d.fn ?? ""].filter(Boolean).join(" ");
  const groups: Pin["groups"] = d.comm ? ["gpio", "comm"] : ["gpio"];
  return pin(
    `P${n}`,
    x,
    y,
    groups,
    `Pin ${n}, ${name}: a GPIO pin. It can be ON (${V}) or OFF (0 V). Never put 5 V into it.${extra ? " " + extra : ""}`,
    { name, silk: "", roles: d.roles },
  );
}

const pins: Pin[] = Array.from({ length: 40 }, (_, i) => makePin(i + 1));

export const PI4: BoardSpec = {
  id: "pi4",
  name: "Raspberry Pi 4 Model B",
  short: "Pi 4 B",
  kind: "Single-board computer",
  chip: "Broadcom BCM2711, 4 × Cortex-A72 (64-bit)",
  clock: "1.5 GHz (1.8 GHz on newer boards)",
  logicVoltage: "3.3 V",
  counts: [
    { label: "Header pins", value: "40" },
    { label: "GPIO", value: "28" },
    { label: "Analog inputs", value: "0" },
  ],
  memory: [
    { label: "RAM", value: "1, 2, 4 or 8 GB LPDDR4" },
    { label: "Storage", value: "microSD card" },
    { label: "Ports", value: "2 × USB 3.0, 2 × USB 2.0, Gigabit Ethernet, 2 × micro-HDMI" },
    { label: "Wireless", value: "Wi-Fi 802.11ac, Bluetooth 5.0" },
  ],
  goodFor:
    "Anything that needs a real computer: a robot that sees with a camera, a home server, a retro game console, or learning Linux and Python. Use its GPIO pins for lights, buttons and sensors.",
  explainer:
    "A single-board computer: a whole computer with an operating system (Linux) on one board. It runs many programs at once and drives a screen, but it takes time to boot and must be shut down properly.",
  gpioNote:
    "The Pi has 28 GPIO pins (GPIO0 to GPIO27) on its 40-pin header. They work at 3.3 V, and GPIO0 and GPIO1 are kept for add-on boards. There are no analog inputs.",
  size: { w: 85, h: 56 },
  pins,
  parts: [
    { id: "soc", name: "BCM2711 processor", tip: "The Pi's brain: four processor cores and the graphics chip, under a metal lid that spreads heat." },
    { id: "ram", name: "Memory (RAM)", tip: "Working memory for Linux and your programs. Depending on the model it holds 1 to 8 GB." },
    { id: "wifi", name: "Wi-Fi and Bluetooth module", tip: "The radio for Wi-Fi and Bluetooth, under a metal shield that keeps out interference." },
    { id: "usb-ctrl", name: "USB 3 controller", tip: "The chip that runs the four USB ports." },
    { id: "eth-phy", name: "Ethernet chip", tip: "Turns network data into the signals that travel down an Ethernet cable." },
    { id: "pmic", name: "Power management chip", tip: "Makes all the different voltages the Pi needs from the 5 V USB-C supply." },
    { id: "gpio-header", name: "40-pin GPIO header", tip: "Where you connect LEDs, buttons, sensors and add-on boards (HATs). Pin 1 is at the end nearest the corner hole." },
    { id: "poe", name: "PoE header", tip: "Four pins for an add-on board that powers the Pi through its network cable (Power over Ethernet)." },
    { id: "usbc", name: "USB-C power", tip: "The power input. Use a 5 V, 3 A USB-C supply." },
    { id: "hdmi", name: "Micro-HDMI ports", tip: "Two video outputs, so the Pi can drive two screens." },
    { id: "audio", name: "Audio and video jack", tip: "Headphones or speakers plug in here. It also carries composite video." },
    { id: "ethernet", name: "Ethernet port", tip: "Plug in a network cable for fast, reliable internet." },
    { id: "usb3", name: "USB 3.0 ports (blue)", tip: "The two fast USB ports. Use them for drives and cameras." },
    { id: "usb2", name: "USB 2.0 ports", tip: "Two USB ports for a keyboard, mouse and other everyday devices." },
    { id: "dsi", name: "Display connector (DSI)", tip: "A ribbon-cable socket for the official touchscreen." },
    { id: "csi", name: "Camera connector (CSI)", tip: "A ribbon-cable socket for a camera module." },
    { id: "leds", name: "Power and activity LEDs", tip: "Red means the Pi has power. Green flickers while it reads the SD card." },
  ],
};
