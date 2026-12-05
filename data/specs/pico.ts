import type { BoardSpec, Pin } from "../types";
import { EXPLAIN_MCU, pin, tipGnd } from "./tips";

/*
 * Raspberry Pi Pico (RP2040), lying with the micro-USB end on the left.
 * Pad positions: KiCad footprint RPi_Pico_SMD_TH (ncarandini/KiCad-RP-Pico), centred
 * origin, rotated so USB is on the left: X = 25.5 + y_kicad, Y = 10.5 + x_kicad.
 * Pins 1–20 run along the bottom row from the USB end; 21–40 come back along the top.
 * Debug pads SWCLK / GND / SWDIO (41–43) sit at the far end.
 * Pin functions: the Pico datasheet pinout (same names as the footprint silkscreen).
 * LED: pico-sdk boards/pico.h, PICO_DEFAULT_LED_PIN 25. Flash: PICO_FLASH_SIZE_BYTES 2 MB.
 */

const BOT = 1.61;
const TOP = 19.39;
const xBot = (n: number) => 1.37 + (n - 1) * 2.54; // pins 1–20
const xTop = (n: number) => 49.63 - (n - 21) * 2.54; // pins 21–40
const V = "3.3 V";

/** GP number → extra roles (default peripheral functions in MicroPython/Arduino). */
const ROLE: Record<number, string[]> = {
  0: ["UART0 TX"],
  1: ["UART0 RX"],
  4: ["I2C0 SDA"],
  5: ["I2C0 SCL"],
  16: ["SPI0 RX"],
  17: ["SPI0 CS"],
  18: ["SPI0 SCK"],
  19: ["SPI0 TX"],
};

function gp(n: number, padNo: number, x: number, y: number): Pin {
  const id = `GP${n}`;
  const roles = ["PWM", ...(ROLE[n] ?? [])];
  const groups: Pin["groups"] = ROLE[n] ? ["gpio", "comm"] : ["gpio"];
  let extra = "Every Pico GPIO can also make PWM, to dim LEDs or drive servos.";
  if (n >= 26) {
    groups.push("analog");
    roles.unshift(`ADC${n - 26}`);
    extra = `It is also analog input ADC${n - 26}: it measures 0 to 3.3 V as a number from 0 to 4095 (MicroPython scales it to 0–65535).`;
  }
  return pin(id, x, y, groups, `${id} (pin ${padNo}): a GPIO pin. It can be ON (${V}) or OFF (0 V). ${extra}`, { roles });
}

const gnd = (padNo: number, x: number, y: number) => pin(`GND-${padNo}`, x, y, ["ground"], tipGnd(`GND (pin ${padNo})`), { name: "GND" });

const bottom: Pin[] = [];
// pins 1–20: GP0..GP15 with GND on 3, 8, 13, 18
{
  let g = 0;
  for (let p = 1; p <= 20; p++) {
    bottom.push([3, 8, 13, 18].includes(p) ? gnd(p, xBot(p), BOT) : gp(g++, p, xBot(p), BOT));
  }
}

const top: Pin[] = [
  gp(16, 21, xTop(21), TOP),
  gp(17, 22, xTop(22), TOP),
  gnd(23, xTop(23), TOP),
  gp(18, 24, xTop(24), TOP),
  gp(19, 25, xTop(25), TOP),
  gp(20, 26, xTop(26), TOP),
  gp(21, 27, xTop(27), TOP),
  gnd(28, xTop(28), TOP),
  gp(22, 29, xTop(29), TOP),
  pin("RUN", xTop(30), TOP, ["other"], "RUN (pin 30): connect it to GND for a moment to restart the Pico. Add a button here for a reset switch."),
  gp(26, 31, xTop(31), TOP),
  gp(27, 32, xTop(32), TOP),
  pin("AGND", xTop(33), TOP, ["ground"], "AGND (pin 33): a quiet ground for analog sensors, so readings are less noisy. Use it like any GND."),
  gp(28, 34, xTop(34), TOP),
  pin("ADC_VREF", xTop(35), TOP, ["power"], "ADC_VREF (pin 35): the reference voltage for the analog inputs. Normally leave it alone.", { name: "VREF" }),
  pin("3V3", xTop(36), TOP, ["power"], "3V3(OUT) (pin 36): a 3.3 V supply for your sensors and small parts. Keep the total current under about 300 mA.", {
    name: "3V3",
  }),
  pin("3V3_EN", xTop(37), TOP, ["other"], "3V3_EN (pin 37): connect it to GND to switch off the Pico's 3.3 V regulator and the whole board.", {
    name: "3V3_EN",
  }),
  gnd(38, xTop(38), TOP),
  pin("VSYS", xTop(39), TOP, ["power"], "VSYS (pin 39): the main power input, 1.8 to 5.5 V. Feed a battery pack here to run without USB."),
  pin("VBUS", xTop(40), TOP, ["power"], "VBUS (pin 40): the 5 V from the USB cable. Use it to power 5 V parts while USB is plugged in."),
];

const debug: Pin[] = [
  pin("SWCLK", 49.4, 7.96, ["other"], "SWCLK: the clock line of the debug port. A debugger uses it to pause and inspect your program.", {
    pad: { w: 1.7, d: 1.7 },
  }),
  pin("GND-D", 49.4, 10.5, ["ground"], tipGnd("GND (debug)"), { name: "GND", pad: { w: 1.7, d: 1.7 } }),
  pin("SWDIO", 49.4, 13.04, ["other"], "SWDIO: the data line of the debug port.", { pad: { w: 1.7, d: 1.7 } }),
];

export const PICO: BoardSpec = {
  id: "pico",
  name: "Raspberry Pi Pico",
  short: "Pico",
  kind: "Microcontroller",
  chip: "RP2040, 2 × Arm Cortex-M0+",
  clock: "133 MHz",
  logicVoltage: "3.3 V",
  counts: [
    { label: "GPIO", value: "26" },
    { label: "PWM channels", value: "16" },
    { label: "Analog inputs", value: "3" },
  ],
  memory: [
    { label: "Flash", value: "2 MB" },
    { label: "SRAM", value: "264 KB" },
  ],
  goodFor:
    "Cheap, fast projects in MicroPython or C: LED strips, game controllers, sensors and robots. It plugs into a breadboard and works at 3.3 V.",
  explainer: EXPLAIN_MCU + " Despite the name, it is not a Raspberry Pi computer.",
  gpioNote: "The Pico has 26: GP0 to GP22 and GP26 to GP28. GP26–GP28 can also read analog voltages. The built-in LED is on GP25, inside the board.",
  size: { w: 51, h: 21 },
  pins: [...bottom, ...top, ...debug],
  parts: [
    { id: "mcu", name: "RP2040 microcontroller", tip: "The brain: two processor cores, 264 KB of memory and the clever PIO blocks that can invent new kinds of pins." },
    { id: "flash", name: "Flash memory chip", tip: "Stores your program, 2 MB of it. The RP2040 has no flash inside, so it reads its code from here." },
    { id: "crystal", name: "12 MHz crystal", tip: "A tiny quartz clock. The RP2040 multiplies it up to run at 133 MHz." },
    { id: "usb", name: "Micro-USB port", tip: "Power the Pico and send it programs from your computer." },
    { id: "bootsel", name: "BOOTSEL button", tip: "Hold it while plugging in USB and the Pico shows up as a USB drive, ready for new firmware." },
    { id: "led", name: "Built-in LED", tip: "A green LED on GP25. Your first program can blink it." },
    { id: "power", name: "Power regulator", tip: "A buck-boost converter and its coil. It makes a steady 3.3 V from anything between 1.8 and 5.5 V." },
    { id: "castellations", name: "Castellated pads", tip: "Half-holes along the edge. You can solder header pins in, or solder the whole Pico flat onto another board." },
  ],
};
