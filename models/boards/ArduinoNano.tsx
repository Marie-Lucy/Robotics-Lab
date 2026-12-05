"use client";

import { useMemo } from "react";
import { roundedRectShape, at, type Hole } from "../shared/pcb";
import { MM } from "../shared/units";
import { BoardPcb } from "../shared/BoardPcb";
import { boardTextures, silkKit, type Art } from "../shared/artwork";
import { PinHeader } from "../shared/PinHeader";
import { Part } from "../shared/interaction";
import { At, FACE } from "../shared/Part";
import { UsbMicro } from "../components/Connectors";
import { Passives, SmdLed, TactSwitch, Tqfp, type Passive } from "../components/SmdParts";
import { NANO } from "@/data/boards";
import type { BoardModelProps } from "./types";

/**
 * Arduino Nano, procedural. Outline, pin pads and the two far-end holes come
 * from the KiCad Arduino_Nano footprint (see data/specs/nano.ts). Part
 * positions on top are estimates (VERIFY.md). Pins point down, so the board
 * stands on them.
 */

const W = NANO.size.w;
const H = NANO.size.h;
export const NANO_MASK = "#0d6a83";
const HOLES: Hole[] = [
  { x: 42.04, y: 16.64, d: 1.78 },
  { x: 42.04, y: 1.4, d: 1.78 },
  { x: 1.4, y: 16.64, d: 1.78 },
  { x: 1.4, y: 1.4, d: 1.78 },
];
const TOP = 16.64;
const BOT = 1.4;
const ROW_CX = (39.5 + 3.94) / 2;

const P = {
  usb: { x: 1.9, y: 9.02 },
  mcu: { x: 27.6, y: 9.02 },
  reset: { x: 18.2, y: 9.02 },
  resonator: { x: 34.6, y: 4.9 },
  ledTx: { x: 11.8, y: 13.2 },
  ledRx: { x: 11.8, y: 11.0 },
  ledOn: { x: 11.8, y: 7.0 },
  ledL: { x: 11.8, y: 4.8 },
};
const ICSP = [36.96, 39.5].flatMap((x) => [6.48, 9.02, 11.56].map((y) => ({ x, y })));

const PASSIVES: Passive[] = [
  { x: 14.2, y: 13.2, kind: "r" },
  { x: 14.2, y: 11.0, kind: "r" },
  { x: 14.2, y: 7.0, kind: "r" },
  { x: 14.2, y: 4.8, kind: "r" },
  { x: 22.4, y: 4.2, kind: "c", rot: true },
  { x: 22.4, y: 13.8, kind: "c", rot: true },
  { x: 33.0, y: 13.6, kind: "c" },
  { x: 34.6, y: 7.2, kind: "c" },
  { x: 8.6, y: 13.8, kind: "c", rot: true },
];

const topPins = NANO.pins.filter((p) => p.y > 9);
const botPins = NANO.pins.filter((p) => p.y < 9);

function traces(a: Art) {
  a.ctx.strokeStyle = "rgba(160,235,240,0.15)";
  topPins.forEach((p, i) => a.line([[p.x, p.y - 1], [p.x, 14.2], [27.6 + (i - 7) * 0.5, 12.6]], 0.2));
  botPins.forEach((p, i) => a.line([[p.x, p.y + 1], [p.x, 3.8], [27.6 + (i - 7) * 0.5, 5.4]], 0.2));
}

function metal(a: Art) {
  silkKit.thtPads(a, NANO.pins, 0.8);
  for (const h of HOLES) a.ring(h.x, h.y, 0.89, 1.4);
  for (const p of ICSP) a.ring(p.x, p.y, 0.5, 0.8);
}

function silk(a: Art) {
  silkKit.rowLabels(a, topPins, -1, 0.8, 1.3);
  silkKit.rowLabels(a, botPins, 1, 0.8, 1.3);
  // pin-1 marker and ICSP frame
  a.rect(39.5, TOP, 1.9, 1.9, 0.12);
  a.rect(38.23, 9.02, 4.6, 7.2, 0.12);
  a.text("ICSP", 41.8, 9.02, 0.8, { rot: Math.PI / 2, weight: 700 });
  a.text("TX", P.ledTx.x - 1.8, P.ledTx.y, 0.7, { weight: 700 });
  a.text("RX", P.ledRx.x - 1.8, P.ledRx.y, 0.7, { weight: 700 });
  a.text("PWR", P.ledOn.x - 2.0, P.ledOn.y, 0.7, { weight: 700 });
  a.text("L", P.ledL.x - 1.6, P.ledL.y, 0.7, { weight: 700 });
  a.rect(P.reset.x, P.reset.y, 4.4, 7.0, 0.12);
  // rotated chip outline
  const r = 6.3;
  a.poly(
    [0, 1, 2, 3].map((k): [number, number] => [P.mcu.x + r * Math.cos((k * Math.PI) / 2), P.mcu.y + r * Math.sin((k * Math.PI) / 2)]),
    false,
  );
}

export function nanoTextures() {
  return boardTextures({ key: "nano", w: W, h: H, mask: NANO_MASK, S: 30, traces, metal, silk, metalColor: "#d6d8dc" });
}

export function ArduinoNano({ silkscreen = true, powered = true, userLed = false, children, ...group }: BoardModelProps) {
  const shape = useMemo(() => roundedRectShape(W, H, 0.5, HOLES), []);
  const tex = useMemo(() => nanoTextures(), []);
  return (
    <group {...group}>
      <group position={[(-W / 2) * MM, 0, (H / 2) * MM]}>
        <BoardPcb shape={shape} textures={tex} silkscreen={silkscreen} mask={NANO_MASK} />
        <Part id="usb">
          <At x={P.usb.x} y={P.usb.y} r={FACE.left}>
            <UsbMicro variant="mini" />
          </At>
        </Part>
        <Part id="mcu">
          <At x={P.mcu.x} y={P.mcu.y} r={Math.PI / 4}>
            <Tqfp body={7} pins={32} pitch={0.8} marking={["ATMEGA328P", "AU"]} />
          </At>
        </Part>
        <Part id="reset">
          <At x={P.reset.x} y={P.reset.y} r={Math.PI / 2}>
            <TactSwitch w={6} d={3.5} h={2.2} />
          </At>
        </Part>
        <Part id="resonator">
          <mesh position={at(P.resonator.x, P.resonator.y, 0.5)} castShadow>
            <boxGeometry args={[3.2 * MM, 1.0 * MM, 1.3 * MM]} />
            <meshStandardMaterial color="#c8b58f" roughness={0.6} />
          </mesh>
        </Part>
        <Part id="leds">
          <At x={P.ledTx.x} y={P.ledTx.y}>
            <SmdLed color="#ffb020" lit={false} />
          </At>
          <At x={P.ledRx.x} y={P.ledRx.y}>
            <SmdLed color="#ffb020" lit={false} />
          </At>
          <At x={P.ledOn.x} y={P.ledOn.y}>
            <SmdLed color="#3ad16a" lit={powered} />
          </At>
          <At x={P.ledL.x} y={P.ledL.y}>
            <SmdLed color="#ffb020" lit={powered && userLed} />
          </At>
        </Part>
        <Passives items={PASSIVES} />
        <Part id="headers">
          <PinHeader kind="male" cols={15} mount="bottom" position={at(ROW_CX, TOP)} />
          <PinHeader kind="male" cols={15} mount="bottom" position={at(ROW_CX, BOT)} />
        </Part>
        {children}
      </group>
    </group>
  );
}
