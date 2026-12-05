/**
 * Shared data types for boards. Coordinates are board-local millimetres with
 * the origin at the lower-left corner of the PCB (USB side on the left for the
 * Uno), +x to the right, +y towards the back edge.
 */

/** Layer a pin belongs to in Explore mode. A pin can be in several. */
export type PinGroup = "power" | "ground" | "gpio" | "analog" | "comm" | "other";

export type Pin = {
  /** Stable id, e.g. "D13" or "GND-2". */
  id: string;
  /** Short name shown in pin labels and tooltip titles. */
  name: string;
  /** What is printed on the board's silkscreen next to the pin ("" if nothing). */
  silk: string;
  x: number;
  y: number;
  groups: PinGroup[];
  /** Extra roles, e.g. ["PWM", "SPI SCK", "Built-in LED"]. */
  roles?: string[];
  /** Plain-English tooltip. */
  tip: string;
  /** Pad size in mm when it is not a 0.1" header pin (edge-connector rings and strips). */
  pad?: { w: number; d: number };
};

export type PartInfo = {
  id: string;
  name: string;
  /** Plain-English "what this does". */
  tip: string;
};

export type BoardId = "uno" | "mega" | "nano" | "pi4" | "pico" | "esp32" | "esp8266" | "microbit";

export type BoardSpec = {
  id: BoardId;
  /** Short name for carousels. */
  short: string;
  name: string;
  kind: "Microcontroller" | "Single-board computer";
  chip: string;
  clock: string;
  logicVoltage: string;
  /** Headline pin counts, as the maker states them. */
  counts: { label: string; value: string }[];
  memory: { label: string; value: string }[];
  goodFor: string;
  /** One-line "microcontroller vs single-board computer" explainer. */
  explainer: string;
  /** Text for the "What is GPIO?" card: which pins are GPIO on this board. */
  gpioNote: string;
  size: { w: number; h: number };
  pins: Pin[];
  parts: PartInfo[];
};
