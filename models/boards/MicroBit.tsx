"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { MM, PCB_THICKNESS } from "../shared/units";
import { at } from "../shared/pcb";
import { BoardPcb } from "../shared/BoardPcb";
import { boardTextures, type Art } from "../shared/artwork";
import { Part } from "../shared/interaction";
import { At, FACE } from "../shared/Part";
import { UsbMicro } from "../components/Connectors";
import { SmdLed, TactSwitch } from "../components/SmdParts";
import { MICROBIT } from "@/data/boards";
import type { BoardModelProps } from "./types";

/**
 * BBC micro:bit V2 (front), procedural. Outline size, ring centres, LED grid
 * (17.8 + 4 mm steps, rows 28 → 12 mm), button and logo positions are taken
 * from the official assembly drawing. The back is only sketched: USB and the
 * battery socket, so the board sits at the right height.
 */

const W = MICROBIT.size.w;
const H = MICROBIT.size.h;
export const MICROBIT_MASK = "#16171a";
export const MICROBIT_BACK_HEIGHT = 5.5;
const RINGS = MICROBIT.pins.filter((p) => p.pad && p.pad.w > 3);
const STRIPS = MICROBIT.pins.filter((p) => p.pad && p.pad.w < 3);
const RING_HOLE = 4.0;

/** 5 × 5 LED grid: column x, row y (row 0 at the top). */
const ledX = (c: number) => 17.8 + c * 4;
const ledY = (r: number) => 28 - r * 4;

const HEART = ["01010", "11111", "11111", "01110", "00100"];
const SMALL = ["00000", "01010", "01110", "00100", "00000"];

function outline() {
  const s = new THREE.Shape();
  const r = 3.0;
  s.moveTo(r, 0);
  for (const ring of RINGS) {
    const half = 1.35;
    s.lineTo(ring.x - half, 0);
    s.quadraticCurveTo(ring.x, 1.2, ring.x + half, 0);
  }
  s.lineTo(W - r, 0);
  s.quadraticCurveTo(W, 0, W, r);
  s.lineTo(W, H - r);
  s.quadraticCurveTo(W, H, W - r, H);
  s.lineTo(r, H);
  s.quadraticCurveTo(0, H, 0, H - r);
  s.lineTo(0, r);
  s.quadraticCurveTo(0, 0, r, 0);
  for (const ring of RINGS) {
    const p = new THREE.Path();
    p.absarc(ring.x, ring.y, RING_HOLE / 2, 0, Math.PI * 2, true);
    s.holes.push(p);
  }
  return s;
}

function metal(a: Art) {
  for (const p of STRIPS) a.fillRect(p.x, p.y, p.pad!.w, p.pad!.d, 0.15);
  for (const p of RINGS) {
    a.fillRect(p.x, 3.3, 5.0, 6.6, 0.4);
    a.dot(p.x, p.y, 3.15);
  }
  // touch logo pad
  a.fillRect(25.85, 34.0, 8.7, 4.9, 2.45);
}

function silk(a: Art) {
  // ring labels
  for (const p of RINGS) a.text(p.silk, p.x, 11.1, p.silk.length > 1 ? 1.5 : 1.9, { weight: 800 });
  // A and B triangles with knocked-out letters
  a.poly([[5.9, 16.1], [2.8, 13.0], [5.9, 13.0]]);
  a.poly([[45.9, 28.5], [49.2, 28.5], [45.9, 25.3]]);
  a.ctx.fillStyle = MICROBIT_MASK;
  a.text("A", 4.85, 13.95, 1.6, { weight: 800 });
  a.text("B", 46.85, 27.5, 1.6, { weight: 800 });
  a.ctx.fillStyle = "#fff";
  // decorative graphic in the top-left corner (drawn faintly)
  a.ctx.globalAlpha = 0.22;
  a.poly([[0.0, 31.8], [0, 42], [11.5, 42]]);
  a.poly([[11.8, 36.3], [11.8, 42], [17.6, 42]]);
  a.poly([[17.8, 37.8], [17.8, 42], [21.3, 42]]);
  a.ctx.globalAlpha = 1;
  // button outlines
  for (const x of [5.86, 45.74]) a.rect(x, 20.96, 6.0, 6.0, 0.12);
}

export function microbitTextures() {
  return boardTextures({ key: "microbit", w: W, h: H, mask: MICROBIT_MASK, S: 24, metal, silk, mottle: 0.5 });
}

export function MicroBit({ silkscreen = true, powered = true, userLed = false, children, ...group }: BoardModelProps) {
  const shape = useMemo(() => outline(), []);
  const tex = useMemo(() => microbitTextures(), []);
  const pattern = userLed ? HEART : SMALL;
  const battery = useMemo(() => new THREE.MeshStandardMaterial({ color: "#f1ede4", roughness: 0.55 }), []);

  return (
    <group {...group}>
      <group position={[(-W / 2) * MM, 0, (H / 2) * MM]}>
        <BoardPcb shape={shape} textures={tex} silkscreen={silkscreen} mask={MICROBIT_MASK} />

        <Part id="matrix">
          {Array.from({ length: 25 }, (_, i) => {
            const r = Math.floor(i / 5);
            const c = i % 5;
            return (
              <At key={i} x={ledX(c)} y={ledY(r)} r={Math.PI / 2}>
                <SmdLed color="#ff2a1a" lit={powered && pattern[r][c] === "1"} intensity={0.22} />
              </At>
            );
          })}
        </Part>
        <Part id="button-a">
          <At x={5.86} y={20.96}>
            <TactSwitch w={6} d={6} h={3.1} round />
          </At>
        </Part>
        <Part id="button-b">
          <At x={45.74} y={20.96}>
            <TactSwitch w={6} d={6} h={3.1} round />
          </At>
        </Part>
        <Part id="mic-led">
          <At x={34.0} y={31.8}>
            <SmdLed color="#ff2a1a" lit={false} />
          </At>
        </Part>
        {/* invisible hit areas for parts that are flat artwork */}
        <Part id="logo">
          <mesh position={at(25.85, 34.0, 0.15)}>
            <boxGeometry args={[8.7 * MM, 0.3 * MM, 4.9 * MM]} />
            <meshBasicMaterial visible={false} />
          </mesh>
        </Part>

        {/* back side: USB socket and battery connector */}
        <group position={[0, -PCB_THICKNESS * MM, 0]} rotation-z={Math.PI}>
          <Part id="usb">
            <group position={[(-25.8) * MM, 0, (-39.6) * MM]}>
              <group rotation-y={FACE.top}>
                <UsbMicro />
              </group>
            </group>
          </Part>
          <Part id="battery">
            <mesh position={[-12.0 * MM, 2.75 * MM, -37.4 * MM]} material={battery} castShadow>
              <boxGeometry args={[6.0 * MM, 5.5 * MM, 4.5 * MM]} />
            </mesh>
          </Part>
        </group>
        {children}
      </group>
    </group>
  );
}
