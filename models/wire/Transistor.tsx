"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { MM, PITCH } from "../shared/units";
import { makeCanvas, toTexture, SILK_FONT } from "../shared/canvas";
import { epoxy } from "../shared/materials";
import { IN_HOLE, Lead } from "./common";

/**
 * TO-92 NPN transistor (PN2222A): the half-round black body with its flat,
 * printed face towards the front (+z). Legs left to right: E, B, C.
 */
let markTex: THREE.Texture | null = null;
function mark() {
  if (markTex) return markTex;
  const { c, ctx } = makeCanvas(128, 128);
  ctx.fillStyle = "#18191c";
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "rgba(220,222,226,0.85)";
  ctx.textAlign = "center";
  ctx.font = `600 22px ${SILK_FONT}`;
  ctx.fillText("PN2222A", 64, 52);
  ctx.font = `500 18px ${SILK_FONT}`;
  ctx.fillText("331", 64, 80);
  markTex = toTexture(c);
  return markTex;
}

export function Transistor() {
  const { geo, mats } = useMemo(() => {
    const s = new THREE.Shape();
    const r = 2.4;
    const flat = 1.0; // flat face sits 1.0 mm in front of the round's centre
    const a = Math.acos(flat / r);
    s.moveTo(-r * Math.sin(a), flat);
    s.lineTo(r * Math.sin(a), flat);
    s.absarc(0, 0, r, Math.PI / 2 - a, Math.PI / 2 + a - Math.PI * 2, true);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 4.6, bevelEnabled: true, bevelSize: 0.15, bevelThickness: 0.15, bevelSegments: 2, curveSegments: 24 });
    geo.rotateX(-Math.PI / 2); // extrude upwards; shape y → scene −z
    geo.rotateY(Math.PI); // flat face towards +z
    geo.scale(MM, MM, MM);
    const face = new THREE.MeshStandardMaterial({ map: mark(), roughness: 0.6 });
    return { geo, mats: { face } };
  }, []);
  const cx = PITCH;
  const by = 3.2;
  return (
    <group>
      <mesh geometry={geo} material={epoxy()} position={[cx * MM, by * MM, 0]} castShadow />
      <mesh position={[cx * MM, (by + 2.4) * MM, 1.03 * MM]} material={mats.face}>
        <planeGeometry args={[3.6 * MM, 3.6 * MM]} />
      </mesh>
      {[0, 1, 2].map((k) => (
        <Lead key={k} points={[[k * PITCH, IN_HOLE, 0], [k * PITCH, 1.4, 0], [cx + (k - 1) * 1.27, by + 0.2, 0]]} radius={0.24} />
      ))}
    </group>
  );
}
