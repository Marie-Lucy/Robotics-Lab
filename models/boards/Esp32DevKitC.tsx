"use client";

import { useMemo } from "react";
import { roundedRectShape, at } from "../shared/pcb";
import { MM } from "../shared/units";
import { BoardPcb } from "../shared/BoardPcb";
import { boardTextures, silkKit, type Art } from "../shared/artwork";
import { PinHeader } from "../shared/PinHeader";
import { Part } from "../shared/interaction";
import { At, FACE } from "../shared/Part";
import { UsbMicro } from "../components/Connectors";
import { ShieldCan } from "../components/Modules";
import { Passives, Qfn, SmdLed, Sot223, TactSwitch, type Passive } from "../components/SmdParts";
import { ESP32 } from "@/data/boards";
import type { BoardModelProps } from "./types";

/**
 * ESP32-DevKitC V4 with an ESP32-WROOM-32E module, procedural.
 * PCB 48.26 × 27.94 mm; the module overhangs 6.04 mm, to 54.30 mm (Espressif dimension
 * drawing, also for the header rows). Part positions on the carrier are estimates (VERIFY.md).
 */

const W = ESP32.size.w;
const H = ESP32.size.h;
export const ESP32_MASK = "#17181b";
const J2Y = 26.67;
const J3Y = 1.27;
const ROW_CX = (47.01 + 1.29) / 2;

/** WROOM-32E module: 25.5 × 18 mm PCB, can over the inner part, antenna at the end. */
const MOD = { x0: 28.8, y0: 4.97, w: 25.5, d: 18, t: 0.8 };

const P = {
  usb: { x: 1.9, y: 13.95 },
  bridge: { x: 12.6, y: 13.95 },
  reg: { x: 20.2, y: 19.4 },
  en: { x: 4.6, y: 5.6 },
  boot: { x: 4.6, y: 22.3 },
  led: { x: 9.6, y: 4.6 },
};

const PASSIVES: Passive[] = [
  { x: 9.6, y: 6.6, kind: "r" },
  { x: 16.6, y: 11.0, kind: "c", rot: true },
  { x: 16.6, y: 17.0, kind: "c", rot: true },
  { x: 24.4, y: 19.4, kind: "c", size: "0805", rot: true },
  { x: 24.4, y: 8.4, kind: "c", size: "0805", rot: true },
  { x: 20.2, y: 8.6, kind: "r" },
  { x: 20.2, y: 10.4, kind: "r" },
  { x: 8.6, y: 18.6, kind: "c" },
  { x: 8.6, y: 9.4, kind: "c" },
  { x: 26.6, y: 13.9, kind: "c", rot: true },
];

const j2 = ESP32.pins.filter((p) => p.y > 14);
const j3 = ESP32.pins.filter((p) => p.y < 14);

function traces(a: Art) {
  a.ctx.strokeStyle = "rgba(200,210,220,0.10)";
  j2.forEach((p) => p.x > 27 && a.line([[p.x, p.y - 1], [p.x, 23.6]], 0.25));
  j3.forEach((p) => p.x > 27 && a.line([[p.x, p.y + 1], [p.x, 4.2]], 0.25));
  j2.forEach((p, i) => p.x < 27 && a.line([[p.x, p.y - 1], [p.x, 24.4], [27.6, 21 - i * 0.4]], 0.2));
  j3.forEach((p, i) => p.x < 27 && a.line([[p.x, p.y + 1], [p.x, 3.4], [27.6, 7 + i * 0.4]], 0.2));
  for (const dy of [-0.5, 0.5]) a.line([[4.6, 13.95 + dy], [10.0, 13.95 + dy]], 0.25);
}

function metal(a: Art) {
  silkKit.thtPads(a, ESP32.pins, 0.8);
}

function silk(a: Art) {
  silkKit.rowLabels(a, j2, -1, 0.85, 1.4);
  silkKit.rowLabels(a, j3, 1, 0.85, 1.4);
  a.text("EN", P.en.x + 3.6, P.en.y, 0.9, { weight: 700 });
  a.text("BOOT", P.boot.x + 4.4, P.boot.y, 0.9, { weight: 700 });
  a.rect(P.bridge.x, P.bridge.y, 6.0, 6.0, 0.12);
}

function moduleTraces(a: Art) {
  // meandering inverted-F antenna, as copper under the black mask
  a.ctx.strokeStyle = "rgba(210,215,220,0.35)";
  const x0 = 19.6;
  const pts: [number, number][] = [[x0, 2.0], [x0, 15.6]];
  for (let i = 0; i < 6; i++) {
    const x = x0 + 0.95 * i;
    pts.push([x, i % 2 ? 2.4 : 15.6], [x + 0.95, i % 2 ? 2.4 : 15.6]);
  }
  a.line(pts.slice(1), 0.45);
  a.line([[x0, 2.0], [x0 - 1.6, 2.0]], 0.45);
}

function moduleMetal(a: Art) {
  // castellated pads around three sides
  for (let i = 0; i < 14; i++) {
    a.fillRect(1.0 + i * 1.27, 0.4, 0.9, 0.8);
    a.fillRect(1.0 + i * 1.27, 17.6, 0.9, 0.8);
  }
  for (let i = 0; i < 10; i++) a.fillRect(0.4, 3.3 + i * 1.27, 0.8, 0.9);
}

function moduleTextures() {
  return boardTextures({ key: "wroom32e", w: MOD.w, h: MOD.d, mask: "#121315", S: 30, traces: moduleTraces, metal: moduleMetal, mottle: 0.5 });
}

export function esp32Textures() {
  return boardTextures({ key: "esp32", w: W, h: H, mask: ESP32_MASK, S: 24, traces, metal, silk, metalColor: "#d6d8dc", mottle: 0.6 });
}

export function Esp32DevKitC({ silkscreen = true, powered = true, children, ...group }: BoardModelProps) {
  const shape = useMemo(() => roundedRectShape(W, H, 0.6), []);
  const modShape = useMemo(() => roundedRectShape(MOD.w, MOD.d, 0.3), []);
  const tex = useMemo(() => esp32Textures(), []);
  const modTex = useMemo(() => moduleTextures(), []);
  return (
    <group {...group}>
      <group position={[(-W / 2) * MM, 0, (H / 2) * MM]}>
        <BoardPcb shape={shape} textures={tex} silkscreen={silkscreen} mask={ESP32_MASK} />

        {/* the module: its own little PCB with a can and the antenna */}
        <group position={at(MOD.x0, MOD.y0, MOD.t)}>
          <Part id="antenna">
            <BoardPcb shape={modShape} textures={modTex} silkscreen mask="#121315" thickness={MOD.t} />
          </Part>
          <Part id="module">
            <At x={9.6} y={MOD.d / 2}>
              <ShieldCan w={17.4} d={16.2} h={2.4} lines={["ESP32-WROOM-32E", "", "ESP32-D0WD-V3", "4MB FLASH"]} />
            </At>
          </Part>
        </group>

        <Part id="usb">
          <At x={P.usb.x} y={P.usb.y} r={FACE.left}>
            <UsbMicro />
          </At>
        </Part>
        <Part id="usb-serial">
          <At x={P.bridge.x} y={P.bridge.y}>
            <Qfn size={5} marking={["CP2102N"]} />
          </At>
        </Part>
        <Part id="reg">
          <At x={P.reg.x} y={P.reg.y} r={Math.PI}>
            <Sot223 marking={["1117"]} />
          </At>
        </Part>
        <Part id="en">
          <At x={P.en.x} y={P.en.y}>
            <TactSwitch w={4.2} d={3.2} h={1.6} />
          </At>
        </Part>
        <Part id="boot">
          <At x={P.boot.x} y={P.boot.y}>
            <TactSwitch w={4.2} d={3.2} h={1.6} />
          </At>
        </Part>
        <Part id="led-power">
          <At x={P.led.x} y={P.led.y}>
            <SmdLed color="#ff3030" lit={powered} />
          </At>
        </Part>
        <Passives items={PASSIVES} />
        <Part id="headers">
          <PinHeader kind="male" cols={19} mount="bottom" position={at(ROW_CX, J2Y)} />
          <PinHeader kind="male" cols={19} mount="bottom" position={at(ROW_CX, J3Y)} />
        </Part>
        {children}
      </group>
    </group>
  );
}
