import type { ComponentType } from "react";
import type { BoardId } from "@/data/types";
import type { BoardModelProps } from "./types";
import { ArduinoUno, UNO_HEADER_TOP } from "./ArduinoUno";
import { ArduinoMega, MEGA_HEADER_TOP } from "./ArduinoMega";
import { ArduinoNano } from "./ArduinoNano";
import { RaspberryPi4, PI4_HEADER_TOP } from "./RaspberryPi4";
import { RaspberryPiPico } from "./RaspberryPiPico";
import { Esp32DevKitC } from "./Esp32DevKitC";
import { NodeMcuEsp8266 } from "./NodeMcuEsp8266";
import { MicroBit, MICROBIT_BACK_HEIGHT } from "./MicroBit";

export type BoardModelEntry = {
  Model: ComponentType<BoardModelProps>;
  /** Height of the pin tops (or pads) above the board top, mm. Pin markers sit here. */
  pinTop: number;
  /** How far the board sits above the bench (pins or parts underneath), mm. */
  lift: number;
  /** Hit box for a 0.1" pin, mm (x across the row, z along the board). */
  pinHit: { w: number; d: number };
};

/**
 * Boards whose pins point down stand on them. The bench is at the PCB bottom
 * of an unlifted board, and the pins reach 8.5 mm below the PCB.
 */
const ON_PINS = 8.5;
const PIN_0_1 = { w: 2.54, d: 2.54 };

export const BOARD_MODELS: Record<BoardId, BoardModelEntry> = {
  uno: { Model: ArduinoUno, pinTop: UNO_HEADER_TOP, lift: 0, pinHit: { w: 2.54, d: 3.4 } },
  mega: { Model: ArduinoMega, pinTop: MEGA_HEADER_TOP, lift: 0, pinHit: PIN_0_1 },
  nano: { Model: ArduinoNano, pinTop: 1.4, lift: ON_PINS, pinHit: PIN_0_1 },
  pi4: { Model: RaspberryPi4, pinTop: PI4_HEADER_TOP, lift: 0, pinHit: PIN_0_1 },
  pico: { Model: RaspberryPiPico, pinTop: 0.1, lift: 0, pinHit: PIN_0_1 },
  esp32: { Model: Esp32DevKitC, pinTop: 1.4, lift: ON_PINS, pinHit: PIN_0_1 },
  esp8266: { Model: NodeMcuEsp8266, pinTop: 1.4, lift: ON_PINS, pinHit: PIN_0_1 },
  microbit: { Model: MicroBit, pinTop: 0.1, lift: MICROBIT_BACK_HEIGHT, pinHit: PIN_0_1 },
};
