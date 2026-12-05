import type { BoardId } from "./types";

/**
 * Build mode: which parts go in the tray, in a sensible assembly order, and
 * how the board is soldered. `ids` are the <Part id> groups in the board's
 * model that this tray item reveals. Card text is plain English, one or two
 * short sentences. Tiny resistors and capacitors stay pre-placed (a
 * pick-and-place machine does those in a factory).
 */
export type BuildStep = {
  id: string;
  ids: string[];
  name: string;
  /** "What this does" card, shown after the part snaps in. */
  card: string;
};

export type BuildPlan = {
  steps: BuildStep[];
  /**
   * Where the through-hole pins are soldered:
   *  - "bottom": parts sit on top, pins poke out underneath (board flips over)
   *  - "top": header pins come up from below, solder on the top face
   *  - "none": nothing to solder
   */
  solder: "bottom" | "top" | "none";
  /** One-line explanation shown when the solder step starts. */
  solderIntro: string;
  /** What lights up when it powers on (defaults to the power LED). */
  alive?: string;
  /**
   * Header strips to add for soldering when the model has none (the Pico ships
   * bare): 0.1" male headers under these rows, centred at `cx` (mm).
   */
  addHeaders?: { cols: number; ys: number[]; cx: number };
};

const LEDS_ARDUINO = "ON shows the board has power. L is wired to pin 13. TX and RX flicker when data moves over USB.";

export const BUILD_PLANS: Record<BoardId, BuildPlan> = {
  uno: {
    solder: "bottom",
    solderIntro: "The headers' pins poke through to the underside. Flip the board and solder each one to its pad.",
    steps: [
      { id: "mcu", ids: ["mcu"], name: "ATmega328P chip", card: "The brain. It runs your program, one instruction at a time, 16 million times a second." },
      { id: "resonator", ids: ["resonator"], name: "16 MHz resonator", card: "The heartbeat that sets the main chip's 16 MHz clock." },
      { id: "usb-serial", ids: ["usb-serial"], name: "ATmega16U2 USB chip", card: "Translates between your computer's USB and the main chip, so you can upload programs." },
      { id: "crystal", ids: ["crystal"], name: "16 MHz crystal", card: "A precise quartz heartbeat for the USB chip. USB needs very accurate timing." },
      { id: "reg5", ids: ["reg5"], name: "5 V regulator", card: "Turns the higher voltage from the barrel jack into a steady 5 V for the whole board." },
      { id: "reg33", ids: ["reg33"], name: "3.3 V regulator", card: "Makes the 3.3 V supply for the 3V3 pin, for parts that need a lower voltage." },
      { id: "caps", ids: ["caps"], name: "Smoothing capacitors", card: "Little tanks of charge that smooth out bumps in the power supply." },
      { id: "reset", ids: ["reset"], name: "Reset button", card: "Restarts your program from the beginning." },
      { id: "leds", ids: ["led-on", "led-l", "led-txrx"], name: "Status LEDs", card: LEDS_ARDUINO },
      { id: "usb", ids: ["usb"], name: "USB-B port", card: "Power and programs both come in through this cable from your computer." },
      { id: "jack", ids: ["jack"], name: "Barrel jack", card: "Plug in a wall adapter or battery pack to run the board without a computer." },
      { id: "icsp", ids: ["icsp", "icsp-usb"], name: "ICSP headers", card: "Six-pin headers for programming the chips directly, without USB." },
      { id: "headers", ids: ["header-power", "header-analog", "header-digital"], name: "Pin headers", card: "The sockets for your jumper wires. Every pin you can use from code comes out here." },
    ],
  },
  mega: {
    solder: "bottom",
    solderIntro: "All the header pins poke through to the underside. Flip the board and solder each one to its pad.",
    steps: [
      { id: "mcu", ids: ["mcu"], name: "ATmega2560 chip", card: "The brain, with 100 legs. It has far more pins and memory than the Uno's chip." },
      { id: "crystal", ids: ["crystal"], name: "16 MHz crystal", card: "The heartbeat that sets the 16 MHz clock." },
      { id: "usb-serial", ids: ["usb-serial"], name: "ATmega16U2 USB chip", card: "Translates between your computer's USB and the main chip, so you can upload programs." },
      { id: "reg5", ids: ["reg5"], name: "5 V regulator", card: "Turns the higher voltage from the barrel jack into a steady 5 V for the whole board." },
      { id: "caps", ids: ["caps"], name: "Smoothing capacitors", card: "Little tanks of charge that smooth out bumps in the power supply." },
      { id: "reset", ids: ["reset"], name: "Reset button", card: "Restarts your program from the beginning." },
      { id: "leds", ids: ["led-on", "led-l", "led-txrx"], name: "Status LEDs", card: LEDS_ARDUINO },
      { id: "usb", ids: ["usb"], name: "USB-B port", card: "Power and programs both come in through this cable from your computer." },
      { id: "jack", ids: ["jack"], name: "Barrel jack", card: "Plug in a wall adapter or battery pack to run the board without a computer." },
      { id: "icsp", ids: ["icsp", "icsp-usb"], name: "ICSP headers", card: "Six-pin headers for programming the chips directly, without USB." },
      {
        id: "headers",
        ids: ["header-power", "header-analog", "header-digital", "header-double"],
        name: "Pin headers",
        card: "The sockets for your jumper wires, including the long double row with D22 to D53.",
      },
    ],
  },
  nano: {
    solder: "top",
    solderIntro: "Push the header pins up through the holes from underneath, then solder each one on the top.",
    steps: [
      { id: "mcu", ids: ["mcu"], name: "ATmega328P chip", card: "The same brain as the Uno, in a tiny surface-mount package." },
      { id: "resonator", ids: ["resonator"], name: "16 MHz resonator", card: "The heartbeat that sets the 16 MHz clock." },
      { id: "usb", ids: ["usb"], name: "Mini-USB port", card: "Power and programs both come in through this cable from your computer." },
      { id: "reset", ids: ["reset"], name: "Reset button", card: "Restarts your program from the beginning." },
      { id: "leds", ids: ["leds"], name: "Status LEDs", card: "Power, L (pin D13), and TX/RX that flicker when data moves over USB." },
      { id: "headers", ids: ["headers"], name: "Pin headers", card: "Two rows of pins underneath, so the Nano plugs straight into a breadboard." },
    ],
  },
  pi4: {
    solder: "bottom",
    solderIntro: "The GPIO header's 40 pins poke through to the underside. Flip the board and solder each one.",
    steps: [
      { id: "soc", ids: ["soc"], name: "BCM2711 processor", card: "The Pi's brain: four processor cores and the graphics, under a metal lid that spreads heat." },
      { id: "ram", ids: ["ram"], name: "Memory (RAM)", card: "Working memory for Linux and your programs." },
      { id: "pmic", ids: ["pmic"], name: "Power management chip", card: "Makes all the different voltages the Pi needs from the 5 V input." },
      { id: "wifi", ids: ["wifi"], name: "Wi-Fi and Bluetooth module", card: "The radio, under a metal shield that keeps out interference." },
      { id: "usb-ctrl", ids: ["usb-ctrl"], name: "USB 3 controller", card: "The chip that runs the four USB ports." },
      { id: "eth-phy", ids: ["eth-phy"], name: "Ethernet chip", card: "Turns network data into the signals that travel down the cable." },
      { id: "usbc", ids: ["usbc"], name: "USB-C power port", card: "The power input. The Pi needs a 5 V supply that can give enough current." },
      { id: "hdmi", ids: ["hdmi"], name: "Micro-HDMI ports", card: "Two video outputs, so the Pi can drive two screens." },
      { id: "audio", ids: ["audio"], name: "Audio and video jack", card: "Headphones or speakers plug in here." },
      { id: "ethernet", ids: ["ethernet"], name: "Ethernet port", card: "Plug in a network cable for fast, reliable internet." },
      { id: "usb", ids: ["usb3", "usb2"], name: "USB ports", card: "Two fast USB 3.0 ports (blue) and two USB 2.0 ports for a keyboard, mouse and more." },
      { id: "ffc", ids: ["dsi", "csi"], name: "Display and camera connectors", card: "Ribbon-cable sockets for the official touchscreen and camera." },
      { id: "leds", ids: ["leds"], name: "Power and activity LEDs", card: "Red means power. Green flickers when the Pi reads its memory card." },
      { id: "poe", ids: ["poe"], name: "PoE header", card: "Four pins for an add-on that powers the Pi through the network cable." },
      { id: "gpio", ids: ["gpio-header"], name: "40-pin GPIO header", card: "Where you connect LEDs, buttons and sensors. 28 of these pins are GPIO." },
    ],
  },
  pico: {
    solder: "top",
    addHeaders: { cols: 20, ys: [1.61, 19.39], cx: 25.5 },
    alive: "The green LED on GP25 blinks: the Pico is running its first program.",
    solderIntro: "Most people add header pins so the Pico fits a breadboard. Push them up from underneath and solder each one on top.",
    steps: [
      { id: "mcu", ids: ["mcu"], name: "RP2040 chip", card: "The brain: two processor cores designed by Raspberry Pi." },
      { id: "flash", ids: ["flash"], name: "Flash memory chip", card: "Stores your program, even when the power is off. The RP2040 has no flash inside." },
      { id: "crystal", ids: ["crystal"], name: "12 MHz crystal", card: "A precise heartbeat. The chip multiplies it up to its fast working clock." },
      { id: "power", ids: ["power"], name: "Power regulator", card: "A buck-boost converter and its coil. It makes a steady 3.3 V from the input." },
      { id: "bootsel", ids: ["bootsel"], name: "BOOTSEL button", card: "Hold it while plugging in USB and the Pico shows up like a USB drive, ready for new firmware." },
      { id: "led", ids: ["led"], name: "Built-in LED", card: "A green LED wired to GP25, the classic first thing to blink." },
      { id: "usb", ids: ["usb"], name: "Micro-USB port", card: "Power and programs both come in through this cable from your computer." },
    ],
  },
  esp32: {
    solder: "top",
    solderIntro: "Push the header pins up through the holes from underneath, then solder each one on the top.",
    steps: [
      { id: "module", ids: ["module", "antenna"], name: "ESP32-WROOM-32E module", card: "The ESP32 chip, its flash memory and a PCB antenna, all under one metal shield." },
      { id: "usb-serial", ids: ["usb-serial"], name: "USB-to-serial chip", card: "Lets your computer talk to the ESP32 to upload programs and read messages." },
      { id: "reg", ids: ["reg"], name: "3.3 V regulator", card: "Turns 5 V from USB into the 3.3 V the ESP32 runs on." },
      { id: "usb", ids: ["usb"], name: "Micro-USB port", card: "Power and programs both come in through this cable from your computer." },
      { id: "en", ids: ["en"], name: "EN (reset) button", card: "Restarts the board." },
      { id: "boot", ids: ["boot"], name: "BOOT button", card: "Hold it while resetting to put the ESP32 into upload mode." },
      { id: "led", ids: ["led-power"], name: "Power LED", card: "Lights up when the board has power." },
      { id: "headers", ids: ["headers"], name: "Pin headers", card: "Two rows of 19 pins underneath, for a breadboard or jumper wires." },
    ],
  },
  esp8266: {
    solder: "top",
    alive: "The small blue LED blinks: the ESP8266 is running its first program.",
    solderIntro: "Push the header pins up through the holes from underneath, then solder each one on the top.",
    steps: [
      { id: "module", ids: ["module"], name: "ESP-12E module", card: "The ESP8266 chip and its flash memory under a metal shield, with a zig-zag Wi-Fi antenna." },
      { id: "usb-serial", ids: ["usb-serial"], name: "USB-to-serial chip", card: "Lets your computer talk to the ESP8266 to upload programs and read messages." },
      { id: "reg", ids: ["reg"], name: "3.3 V regulator", card: "Turns 5 V from USB into the 3.3 V the ESP8266 runs on." },
      { id: "usb", ids: ["usb"], name: "Micro-USB port", card: "Power and programs both come in through this cable from your computer." },
      { id: "rst", ids: ["rst"], name: "RST button", card: "Restarts the board." },
      { id: "flash", ids: ["flash-btn"], name: "FLASH button", card: "Hold it while resetting to put the ESP8266 into upload mode." },
      { id: "led", ids: ["led"], name: "Built-in LEDs", card: "Blue LEDs your code can switch. Careful: they light up when the pin is LOW." },
      { id: "headers", ids: ["headers"], name: "Pin headers", card: "Two rows of 15 pins underneath, for a breadboard or jumper wires." },
    ],
  },
  microbit: {
    solder: "none",
    alive: "The LED display lights up.",
    solderIntro: "No soldering needed. The micro:bit has no pin holes: you clip crocodile leads onto the big rings instead.",
    steps: [
      { id: "matrix", ids: ["matrix"], name: "5 × 5 LED display", card: "25 red LEDs. Show icons, scroll text, or even sense light with them." },
      { id: "button-a", ids: ["button-a"], name: "Button A", card: "A push button your code can read." },
      { id: "button-b", ids: ["button-b"], name: "Button B", card: "A second push button your code can read." },
      { id: "mic-led", ids: ["mic-led"], name: "Microphone LED", card: "Lights up when the built-in microphone is listening." },
    ],
  },
};
