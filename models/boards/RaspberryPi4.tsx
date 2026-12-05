"use client";

import { useMemo } from "react";
import { roundedRectShape, at, type Hole } from "../shared/pcb";
import { MM } from "../shared/units";
import { BoardPcb } from "../shared/BoardPcb";
import { boardTextures, type Art } from "../shared/artwork";
import { PinHeader } from "../shared/PinHeader";
import { Part } from "../shared/interaction";
import { At, FACE } from "../shared/Part";
import { AudioJack, Ffc, MicroHdmi, Rj45, UsbADual, UsbC } from "../components/Connectors";
import { HeatSpreaderChip, Inductor, ShieldCan } from "../components/Modules";
import { MarkedBody, Passives, Qfn, SmdLed, type Passive } from "../components/SmdParts";
import { PI4 } from "@/data/boards";
import type { BoardModelProps } from "./types";

/**
 * Raspberry Pi 4 Model B, procedural. Board 85 × 56 mm with 3 mm corners and
 * M2.5 holes on a 58 × 49 mm grid (official mechanical drawing). Connector
 * centres follow the drawing's published values; chip positions are estimated
 * (VERIFY.md). Lower-left origin, USB-C / HDMI edge at y = 0.
 */

const W = PI4.size.w;
const H = PI4.size.h;
export const PI4_MASK = "#21894a";
const HOLES: Hole[] = [
  { x: 3.5, y: 3.5, d: 2.75 },
  { x: 61.5, y: 3.5, d: 2.75 },
  { x: 3.5, y: 52.5, d: 2.75 },
  { x: 61.5, y: 52.5, d: 2.75 },
];
export const PI4_HEADER_TOP = 8.5;

const L = {
  usbc: { x: 11.2, y: 2.9 },
  hdmi0: { x: 26.0, y: 3.0 },
  hdmi1: { x: 39.5, y: 3.0 },
  audio: { x: 53.5, y: 4.6 },
  eth: { x: 77.4, y: 45.75 },
  usb3: { x: 79.25, y: 27.0 },
  usb2: { x: 79.25, y: 9.0 },
  dsi: { x: 4.2, y: 29.0 },
  csi: { x: 45.4, y: 12.0 },
  soc: { x: 29.0, y: 32.0 },
  ram: { x: 45.5, y: 32.5 },
  wifi: { x: 14.0, y: 43.0 },
  vl805: { x: 59.5, y: 21.0 },
  phy: { x: 62.0, y: 36.5 },
  pmic: { x: 12.5, y: 17.5 },
  poe: { x: 58.6, y: 46.0 },
  ledPwr: { x: 2.0, y: 11.6 },
  ledAct: { x: 2.0, y: 14.4 },
};

const PASSIVES: Passive[] = [
  ...[19, 21, 23, 25, 37, 39].map((x) => ({ x, y: 41.5, kind: "c" as const })),
  ...[20, 22, 24].map((x) => ({ x, y: 23.6, kind: "c" as const })),
  ...[36.2, 38.0].flatMap((x) => [22, 25, 28].map((y) => ({ x, y, kind: "c" as const, rot: true }))),
  { x: 8.6, y: 20.5, kind: "c", size: "0805" },
  { x: 8.6, y: 23.2, kind: "c", size: "0805" },
  { x: 16.5, y: 13.2, kind: "r" },
  { x: 19.0, y: 13.2, kind: "r" },
  { x: 5.0, y: 11.6, kind: "r" },
  { x: 5.0, y: 14.4, kind: "r" },
  { x: 54.5, y: 26.5, kind: "c" },
  { x: 54.5, y: 28.5, kind: "c" },
  { x: 66.0, y: 31.0, kind: "c", rot: true },
  { x: 67.8, y: 31.0, kind: "c", rot: true },
  { x: 57.0, y: 40.5, kind: "r" },
  { x: 59.2, y: 40.5, kind: "r" },
  { x: 33.0, y: 8.6, kind: "c" },
  { x: 47.6, y: 22.5, kind: "r", rot: true },
];

function traces(a: Art) {
  // SoC to RAM: a wide bus of parallel lines
  for (let i = 0; i < 12; i++) {
    const y = 27 + i * 0.85;
    a.line([[36.0, y], [38.0, y]], 0.22);
  }
  // SoC fan-out to the GPIO header (illustrative)
  for (let i = 0; i < 16; i++) {
    const x0 = 23.5 + i * 0.75;
    const x1 = 9.6 + i * 2.54;
    a.line([[x0, 39.6], [x0, 44.5 - (i % 4) * 0.4], [x1, 48.8], [x1, 50.2]], 0.18);
  }
  // HDMI pairs
  for (const hx of [26, 39.5]) for (let i = 0; i < 4; i++) a.line([[hx - 1.6 + i * 1.05, 7.2], [hx - 1.6 + i * 1.05, 12.5], [27 + i * 1.3, 23.8]], 0.2);
  // USB 3 lanes to the controller
  for (let i = 0; i < 4; i++) a.line([[63.2, 20.0 + i * 0.9], [69.0, 20.0 + i * 0.9], [70.5, 22 + i * 1.6]], 0.2);
  // vias
  for (const [x, y] of [[20, 30], [22.5, 35], [38, 38], [52, 40], [55, 16], [16, 26], [9, 37], [68, 14], [64, 42], [33, 16], [48, 18], [23, 11]] as [number, number][]) a.dot(x, y, 0.3);
}

function metal(a: Art) {
  // gold-plated mounting-hole rings (6 mm pads)
  for (const h of HOLES) a.ring(h.x, h.y, 1.3, 3.0);
  // RUN / GLOBAL_EN pads (J2)
  for (const x of [11.2, 13.74, 16.28]) a.ring(x, 33.6, 0.45, 0.85);
  // test pads near the edge
  for (const [x, y] of [[20.5, 9], [22.5, 9], [48.5, 7.5], [66, 6]] as [number, number][]) a.dot(x, y, 0.6);
}

function silk(a: Art) {
  a.text("Raspberry Pi 4 Model B", 41.5, 46.4, 1.7, { weight: 600 });
  a.text("© Raspberry Pi 2018", 41.5, 44.2, 1.5, { weight: 500 });
  a.rect(32.5, 52.5, 51.4, 5.4, 0.15);
  a.text("GPIO", 12.0, 48.2, 1.3, { weight: 700 });
  a.text("DISPLAY", 7.6, 29.0, 1.3, { weight: 700, rot: Math.PI / 2 });
  a.text("CAMERA", 48.6, 12.0, 1.2, { weight: 700, rot: Math.PI / 2 });
  a.text("POWER IN", 11.2, 8.4, 1.2, { weight: 700 });
  a.text("HDMI0", 26.0, 8.6, 1.2, { weight: 700 });
  a.text("HDMI1", 39.5, 8.6, 1.2, { weight: 700 });
  a.text("AUDIO", 53.5, 12.6, 1.1, { weight: 700 });
  a.text("RUN", 11.2, 35.6, 1.0, { weight: 700 });
  a.text("GLOBAL_EN", 15.0, 31.6, 1.0, { weight: 700 });
  a.text("J2", 18.4, 33.6, 1.0, { weight: 700 });
  a.text("PWR", 4.2, 9.6, 0.9, { weight: 700 });
  a.text("ACT", 4.2, 16.4, 0.9, { weight: 700 });
  a.text("PoE", 58.6, 49.0, 1.0, { weight: 700 });
  a.text("USB2", 70.0, 2.0, 1.1, { weight: 700 });
  a.text("USB3", 70.0, 36.0, 1.1, { weight: 700 });
  a.text("1", 7.0, 50.0, 1.1, { weight: 700 });
  // pin-1 square marker on the header outline
  a.rect(8.37, 51.23, 2.4, 2.4, 0.12);
}

export function piTextures() {
  return boardTextures({ key: "pi4", w: W, h: H, mask: PI4_MASK, S: 20, traces, metal, silk, traceColor: "rgba(190,255,190,0.16)" });
}

export function RaspberryPi4({ silkscreen = true, powered = true, userLed = false, children, ...group }: BoardModelProps) {
  const shape = useMemo(() => roundedRectShape(W, H, 3, HOLES), []);
  const tex = useMemo(() => piTextures(), []);

  return (
    <group {...group}>
      <group position={[(-W / 2) * MM, 0, (H / 2) * MM]}>
        <BoardPcb shape={shape} textures={tex} silkscreen={silkscreen} mask={PI4_MASK} />

        <Part id="soc">
          <At x={L.soc.x} y={L.soc.y}>
            <HeatSpreaderChip size={15} lid={13} />
          </At>
        </Part>
        <Part id="ram">
          <At x={L.ram.x} y={L.ram.y}>
            <MarkedBody w={14} d={10} h={1.0} marking={["D9WHV", "LPDDR4"]} />
          </At>
        </Part>
        <Part id="wifi">
          <At x={L.wifi.x} y={L.wifi.y}>
            <ShieldCan w={11} d={10} h={1.6} />
          </At>
        </Part>
        <Part id="usb-ctrl">
          <At x={L.vl805.x} y={L.vl805.y}>
            <Qfn size={7} marking={["VL805"]} />
          </At>
        </Part>
        <Part id="eth-phy">
          <At x={L.phy.x} y={L.phy.y}>
            <Qfn size={6} marking={["BCM54213"]} />
          </At>
        </Part>
        <Part id="pmic">
          <At x={L.pmic.x} y={L.pmic.y}>
            <Qfn size={5} marking={["PMIC"]} />
          </At>
          <At x={18.8} y={18.6}>
            <Inductor w={4} d={4} h={2} />
          </At>
          <At x={18.8} y={23.4}>
            <Inductor w={3} d={3} h={1.5} />
          </At>
        </Part>

        <Part id="gpio-header">
          <PinHeader kind="male" cols={20} rows={2} position={at(32.5, 52.5)} />
        </Part>
        <Part id="poe">
          <PinHeader kind="male" cols={2} rows={2} position={at(L.poe.x, L.poe.y)} />
        </Part>

        <Part id="usbc">
          <At x={L.usbc.x} y={L.usbc.y} r={FACE.bottom}>
            <UsbC />
          </At>
        </Part>
        <Part id="hdmi">
          <At x={L.hdmi0.x} y={L.hdmi0.y} r={FACE.bottom}>
            <MicroHdmi />
          </At>
          <At x={L.hdmi1.x} y={L.hdmi1.y} r={FACE.bottom}>
            <MicroHdmi />
          </At>
        </Part>
        <Part id="audio">
          <At x={L.audio.x} y={L.audio.y} r={FACE.bottom}>
            <AudioJack />
          </At>
        </Part>
        <Part id="ethernet">
          <At x={L.eth.x} y={L.eth.y} r={FACE.right}>
            <Rj45 />
          </At>
        </Part>
        <Part id="usb3">
          <At x={L.usb3.x} y={L.usb3.y} r={FACE.right}>
            <UsbADual usb3 />
          </At>
        </Part>
        <Part id="usb2">
          <At x={L.usb2.x} y={L.usb2.y} r={FACE.right}>
            <UsbADual />
          </At>
        </Part>
        <Part id="dsi">
          <At x={L.dsi.x} y={L.dsi.y}>
            <Ffc len={22} />
          </At>
        </Part>
        <Part id="csi">
          <At x={L.csi.x} y={L.csi.y} r={Math.PI}>
            <Ffc len={22} />
          </At>
        </Part>

        <Part id="leds">
          <At x={L.ledPwr.x} y={L.ledPwr.y}>
            <SmdLed color="#ff2a2a" lit={powered} />
          </At>
          <At x={L.ledAct.x} y={L.ledAct.y}>
            <SmdLed color="#36d66a" lit={powered && userLed} />
          </At>
        </Part>

        <Passives items={PASSIVES} />
        {children}
      </group>
    </group>
  );
}
