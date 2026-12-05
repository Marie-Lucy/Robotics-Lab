"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { MM, PITCH } from "../shared/units";
import { makeCanvas, toTexture } from "../shared/canvas";
import { IN_HOLE, Lead } from "./common";

/**
 * 5 mm photoresistor (GL5528 class): white ceramic disc with the orange-red
 * zig-zag CdS track under a clear coat, on two legs 5.08 mm apart.
 */
let faceTex: THREE.Texture | null = null;
function face() {
  if (faceTex) return faceTex;
  const S = 256;
  const { c, ctx } = makeCanvas(S, S);
  ctx.fillStyle = "#efe9dd";
  ctx.fillRect(0, 0, S, S);
  // electrodes: two combs; the track winds between them
  ctx.fillStyle = "#c9c4bb";
  ctx.fillRect(28, 40, 200, 16);
  ctx.fillRect(28, 200, 200, 16);
  ctx.strokeStyle = "#c2461c";
  ctx.lineWidth = 9;
  ctx.lineJoin = "round";
  ctx.beginPath();
  const rows = 9;
  for (let i = 0; i <= rows; i++) {
    const y = 62 + (i * 132) / rows;
    ctx.lineTo(i % 2 ? 44 : 212, y);
    ctx.lineTo(i % 2 ? 212 : 44, y);
  }
  ctx.stroke();
  faceTex = toTexture(c);
  return faceTex;
}

export function Photoresistor() {
  const mats = useMemo(
    () => ({
      top: new THREE.MeshPhysicalMaterial({ map: face(), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 }),
      side: new THREE.MeshStandardMaterial({ color: "#e9e4d8", roughness: 0.5 }),
    }),
    [],
  );
  const cx = PITCH;
  const H = 5.5;
  return (
    <group>
      <mesh position={[cx * MM, H * MM, 0]} material={[mats.side, mats.top, mats.side]} castShadow>
        <cylinderGeometry args={[2.55 * MM, 2.55 * MM, 2.0 * MM, 32]} />
      </mesh>
      <Lead points={[[0, IN_HOLE, 0], [0, 2, 0], [cx - 1.7, H - 1.2, 0]]} radius={0.25} />
      <Lead points={[[2 * PITCH, IN_HOLE, 0], [2 * PITCH, 2, 0], [cx + 1.7, H - 1.2, 0]]} radius={0.25} />
    </group>
  );
}
