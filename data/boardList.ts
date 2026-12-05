/**
 * The eight boards in the lab, by name and kind only. Full, datasheet-checked
 * specs (pins, voltages, clocks) live in data/boards.ts from Phase 2 on.
 */
export type BoardKind = "Microcontroller" | "Single-board computer";

export const BOARD_LIST: { id: string; name: string; kind: BoardKind }[] = [
  { id: "uno", name: "Arduino Uno R3", kind: "Microcontroller" },
  { id: "mega", name: "Arduino Mega 2560", kind: "Microcontroller" },
  { id: "nano", name: "Arduino Nano", kind: "Microcontroller" },
  { id: "pi4", name: "Raspberry Pi 4 Model B", kind: "Single-board computer" },
  { id: "pico", name: "Raspberry Pi Pico", kind: "Microcontroller" },
  { id: "esp32", name: "ESP32 DevKitC", kind: "Microcontroller" },
  { id: "esp8266", name: "NodeMCU ESP8266", kind: "Microcontroller" },
  { id: "microbit", name: "BBC micro:bit V2", kind: "Microcontroller" },
];
