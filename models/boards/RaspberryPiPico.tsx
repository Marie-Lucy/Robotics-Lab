"use client";

import { useMemo } from "react";
import * as THREE from "three";
import type { Hole } from "../shared/pcb";
import { MM } from "../shared/units";
import { BoardPcb } from "../shared/BoardPcb";
import { boardTextures, type Art } from "../shared/artwork";
import { Part } from "../shared/interaction";
import { At, FACE } from "../shared/Part";
import { UsbMicro } from "../components/Connectors";
import { Inductor, SmdCrystal } from "../components/Modules";
import { MarkedBody, Passives, Qfn, SmdLed, TactSwitch, type Passive } from "../components/SmdParts";
import { PICO } from "@/data/boards";
import type { BoardModelProps } from "./types";

/**
 * Raspberry Pi Pico, procedural: a 51 × 21 mm board with 40 castellated
 * edge pads, drawn without headers (the way it ships). Pad positions come from
 * the KiCad footprint (data/specs/pico.ts); chip positions are estimates from
 * the official product photos (VERIFY.md).
 */

const W = PICO.size.w;
const H = PICO.size.h;
export const PICO_MASK = "#1f6e3d";
const CAST_R = 0.55; // castellation half-hole radius
const MOUNT: Hole[] = [
  { x: 2.0, y: 4.8, d: 2.1 },
  { x: 2.0, y: 16.2, d: 2.1 },
  { x: 49.0, y: 4.8, d: 2.1 },
  { x: 49.0, y: 16.2, d: 2.1 },
];
const edgePins = PICO.pins.filter((p) => !p.pad);
const debugPins = PICO.pins.filter((p) => p.pad);
const XS = edgePins.filter((p) => p.y < 10).map((p) => p.x).sort((a, b) => a - b);

/** Outline with half-hole notches at every edge pin, plus through-holes. */
function picoShape() {
  const s = new THREE.Shape();
  const r = 0.4; // corner radius
  s.moveTo(r, 0);
  for (const x of XS) {
    s.lineTo(x - CAST_R, 0);
    s.absarc(x, 0, CAST_R, Math.PI, 0, true);
  }
  s.lineTo(W - r, 0);
  s.quadraticCurveTo(W, 0, W, r);
  s.lineTo(W, H - r);
  s.quadraticCurveTo(W, H, W - r, H);
  for (const x of [...XS].reverse()) {
    s.lineTo(x + CAST_R, H);
    s.absarc(x, H, CAST_R, 0, Math.PI, true);
  }
  s.lineTo(r, H);
  s.quadraticCurveTo(0, H, 0, H - r);
  s.lineTo(0, r);
  s.quadraticCurveTo(0, 0, r, 0);
  const holes: Hole[] = [...MOUNT, ...edgePins.map((p) => ({ x: p.x, y: p.y, d: 1.0 }))];
  for (const h of holes) {
    const p = new THREE.Path();
    p.absarc(h.x, h.y, h.d / 2, 0, Math.PI * 2, true);
    s.holes.push(p);
  }
  return s;
}

const P = {
  usb: { x: 1.2, y: 10.5 },
  bootsel: { x: 9.6, y: 14.0 },
  led: { x: 5.0, y: 15.9 },
  flash: { x: 13.8, y: 7.0 },
  mcu: { x: 24.0, y: 10.5 },
  crystal: { x: 32.6, y: 12.6 },
  reg: { x: 41.2, y: 7.4 },
  inductor: { x: 41.4, y: 13.0 },
};

const PASSIVES: Passive[] = [
  { x: 19.0, y: 15.0, kind: "c" },
  { x: 19.0, y: 6.0, kind: "c" },
  { x: 29.0, y: 15.4, kind: "c" },
  { x: 29.0, y: 5.6, kind: "c" },
  { x: 28.2, y: 10.5, kind: "c", rot: true },
  { x: 35.4, y: 12.6, kind: "c", rot: true },
  { x: 35.4, y: 8.6, kind: "r", rot: true },
  { x: 37.8, y: 7.4, kind: "c", size: "0805", rot: true },
  { x: 44.8, y: 7.4, kind: "c", size: "0805", rot: true },
  { x: 7.2, y: 15.9, kind: "r" },
  { x: 16.6, y: 10.5, kind: "r", rot: true },
  { x: 10.8, y: 7.2, kind: "c" },
];

function traces(a: Art) {
  a.ctx.strokeStyle = "rgba(180,255,200,0.15)";
  edgePins.forEach((p, i) => {
    const inner = p.y < 10 ? 4.6 : 16.4;
    const toY = p.y < 10 ? 7.0 : 14.0;
    a.line([[p.x, p.y < 10 ? 2.2 : 18.8], [p.x, inner], [24 + ((i % 20) - 10) * 0.35, toY]], 0.18);
  });
}

function metal(a: Art) {
  for (const p of edgePins) {
    const y = p.y < 10 ? 1.0 : H - 1.0;
    a.fillRect(p.x, y, 1.5, 2.0, 0.2);
    a.ring(p.x, p.y, 0.5, 0.85);
  }
  for (const h of MOUNT) a.ring(h.x, h.y, 1.05, 1.6);
  for (const p of debugPins) a.dot(p.x, p.y, 0.75);
  // test points on the top
  for (const [x, y] of [[13.0, 12.6], [36.6, 4.6], [45.6, 16.0]] as [number, number][]) a.dot(x, y, 0.45);
}

function silk(a: Art) {
  a.text("Raspberry Pi Pico ©2020", 40.0, 17.4, 1.0, { weight: 600 });
  a.text("BOOTSEL", 9.6, 17.2, 0.8, { weight: 700 });
  a.text("LED", 5.0, 13.9, 0.7, { weight: 700 });
  a.text("DEBUG", 46.6, 10.5, 0.7, { weight: 700, rot: Math.PI / 2 });
  a.text("1", 1.37, 3.6, 0.8, { weight: 700 });
  a.text("2", 3.91, 3.6, 0.8, { weight: 700 });
  a.text("39", 3.91, 17.4, 0.8, { weight: 700 });
  a.text("40", 1.37, 17.4, 0.8, { weight: 700 });
  a.text("20", 49.63, 3.6, 0.8, { weight: 700 });
  a.text("21", 49.63, 17.4, 0.8, { weight: 700 });
  a.rect(P.mcu.x, P.mcu.y, 8.2, 8.2, 0.12);
  a.dot(P.mcu.x - 3.4, P.mcu.y + 3.4, 0.3);
}

export function picoTextures() {
  return boardTextures({ key: "pico", w: W, h: H, mask: PICO_MASK, S: 30, traces, metal, silk });
}

export function RaspberryPiPico({ silkscreen = true, powered = true, userLed = false, children, ...group }: BoardModelProps) {
  const shape = useMemo(() => picoShape(), []);
  const tex = useMemo(() => picoTextures(), []);
  return (
    <group {...group}>
      <group position={[(-W / 2) * MM, 0, (H / 2) * MM]}>
        <BoardPcb shape={shape} textures={tex} silkscreen={silkscreen} mask={PICO_MASK} thickness={1.0} />
        <Part id="usb">
          <At x={P.usb.x} y={P.usb.y} r={FACE.left}>
            <UsbMicro />
          </At>
        </Part>
        <Part id="mcu">
          <At x={P.mcu.x} y={P.mcu.y}>
            <Qfn size={7} marking={["RP2-B2", "20/21"]} />
          </At>
        </Part>
        <Part id="flash">
          <At x={P.flash.x} y={P.flash.y}>
            <MarkedBody w={3.0} d={2.0} h={0.55} marking={["W25Q16"]} />
          </At>
        </Part>
        <Part id="crystal">
          <At x={P.crystal.x} y={P.crystal.y} r={Math.PI / 2}>
            <SmdCrystal />
          </At>
        </Part>
        <Part id="bootsel">
          <At x={P.bootsel.x} y={P.bootsel.y}>
            <TactSwitch w={4.2} d={3.2} h={1.6} round capColor="#ece8df" />
          </At>
        </Part>
        <Part id="led">
          <At x={P.led.x} y={P.led.y}>
            <SmdLed color="#36d66a" lit={powered && userLed} />
          </At>
        </Part>
        <Part id="power">
          <At x={P.reg.x} y={P.reg.y}>
            <MarkedBody w={3.0} d={3.0} h={0.8} marking={[""]} />
          </At>
          <At x={P.inductor.x} y={P.inductor.y}>
            <Inductor w={3.0} d={3.0} h={1.5} />
          </At>
        </Part>
        <Passives items={PASSIVES} />
        {children}
      </group>
    </group>
  );
}
