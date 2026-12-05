"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { MM, PITCH } from "../shared/units";
import { makeCanvas, toTexture, SILK_FONT } from "../shared/canvas";
import { solderMask, steel, blackPlastic } from "../shared/materials";
import { IN_HOLE, Lead } from "./common";

/**
 * HC-SR04 ultrasonic sensor standing on its 4-pin header: blue 45 × 20 mm
 * board facing +z with the two silver transducers (T = send, R = receive)
 * and their dark mesh fronts. Pins: VCC, Trig, Echo, GND.
 */
let pcbTex: THREE.Texture | null = null;
function pcbArt() {
  if (pcbTex) return pcbTex;
  const PX = 12;
  const { c, ctx } = makeCanvas(45 * PX, 20 * PX);
  ctx.fillStyle = "#1f5fa8";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = "#f2f4f7";
  ctx.textAlign = "center";
  ctx.font = `700 ${2.2 * PX}px ${SILK_FONT}`;
  ctx.fillText("HC-SR04", 22.5 * PX, 3 * PX);
  ctx.font = `700 ${1.8 * PX}px ${SILK_FONT}`;
  ctx.fillText("T", 4.5 * PX, 18.5 * PX);
  ctx.fillText("R", 40.5 * PX, 18.5 * PX);
  ctx.font = `600 ${0.85 * PX}px ${SILK_FONT}`;
  ["Vcc", "Trig", "Echo", "Gnd"].forEach((t, i) =>
    ctx.fillText(t, (18.7 + i * 2.54) * PX, 15.6 * PX, 2.3 * PX),
  );
  pcbTex = toTexture(c);
  return pcbTex;
}

let meshTex: THREE.Texture | null = null;
function meshArt() {
  if (meshTex) return meshTex;
  const { c, ctx } = makeCanvas(128, 128);
  ctx.fillStyle = "#2a2c30";
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = "#5b5f66";
  ctx.lineWidth = 1;
  for (let i = 0; i < 128; i += 5) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  meshTex = toTexture(c);
  return meshTex;
}

export const HCSR04_FACE_Z = 1.6 + 12; // front of the transducers, mm in front of the pins

export function Ultrasonic() {
  const mats = useMemo(
    () => ({
      front: new THREE.MeshPhysicalMaterial({ map: pcbArt(), roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
      back: solderMask("#1f5fa8"),
      mesh: new THREE.MeshStandardMaterial({ map: meshArt(), roughness: 0.8 }),
    }),
    [],
  );
  const cx = 1.5 * PITCH;
  const by = 3.2; // PCB bottom edge above the breadboard
  const pcbZ = -1.0;
  return (
    <group>
      {/* PCB */}
      <mesh position={[cx * MM, (by + 10) * MM, pcbZ * MM]} material={[mats.back, mats.back, mats.back, mats.back, mats.front, mats.back]} castShadow>
        <boxGeometry args={[45 * MM, 20 * MM, 1.6 * MM]} />
      </mesh>
      {/* transducers */}
      {[-13, 13].map((x) => (
        <group key={x} position={[(cx + x) * MM, (by + 10.5) * MM, (pcbZ + 0.8) * MM]} rotation-x={-Math.PI / 2}>
          <mesh position-y={-6 * MM} material={steel()} castShadow>
            <cylinderGeometry args={[8 * MM, 8 * MM, 12 * MM, 40, 1, true]} />
          </mesh>
          <mesh position-y={-11.6 * MM} material={mats.mesh}>
            <cylinderGeometry args={[7.6 * MM, 7.6 * MM, 0.4 * MM, 40]} />
          </mesh>
          <mesh position-y={-11.9 * MM} material={steel()} rotation-x={Math.PI / 2}>
            <torusGeometry args={[7.8 * MM, 0.35 * MM, 8, 40]} />
          </mesh>
        </group>
      ))}
      {/* crystal and header plastic */}
      <mesh position={[cx * MM, (by + 14.5) * MM, (pcbZ + 1.6) * MM]} material={steel()} castShadow>
        <boxGeometry args={[10 * MM, 3.6 * MM, 1.6 * MM]} />
      </mesh>
      <mesh position={[cx * MM, 1.9 * MM, 0]} material={blackPlastic()} castShadow>
        <boxGeometry args={[10.2 * MM, 2.5 * MM, 2.5 * MM]} />
      </mesh>
      {[0, 1, 2, 3].map((k) => (
        <Lead key={k} points={[[k * PITCH, IN_HOLE, 0], [k * PITCH, by + 1.5, 0], [k * PITCH, by + 1.5, pcbZ]]} radius={0.32} material={steel()} />
      ))}
    </group>
  );
}
