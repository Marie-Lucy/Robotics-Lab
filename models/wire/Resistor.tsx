"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { MM, PITCH } from "../shared/units";
import { makeCanvas, toTexture } from "../shared/canvas";
import { BAND_HEX, resistorBands } from "@/sim/parts";
import { IN_HOLE, Lead } from "./common";

/**
 * 1/4 W carbon-film resistor: beige "dog-bone" body, 6.3 mm × 2.4 mm, with
 * four colour bands drawn into its texture, leads bent down 4 holes apart.
 */
const LEN = 6.3;
const Y = 2.2; // body centre height

const texCache = new Map<number, THREE.Texture>();
function bandTexture(ohms: number) {
  let t = texCache.get(ohms);
  if (t) return t;
  const { c, ctx } = makeCanvas(16, 256);
  // v runs along the body (lathe profile), u around it
  ctx.fillStyle = "#dcc59a";
  ctx.fillRect(0, 0, 16, 256);
  const bands = resistorBands(ohms);
  const at = [0.27, 0.38, 0.49, 0.72];
  bands.forEach((b, i) => {
    ctx.fillStyle = BAND_HEX[b];
    ctx.fillRect(0, 256 * (1 - at[i]) - 12, 16, 22);
  });
  t = toTexture(c);
  texCache.set(ohms, t);
  return t;
}

export function Resistor({ ohms }: { ohms: number }) {
  const { geo, mat } = useMemo(() => {
    const prof: THREE.Vector2[] = [];
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = t * LEN;
      // bulbous ends, slimmer middle
      const end = Math.min(t, 1 - t);
      const r = end < 0.04 ? 0.5 + end * 18 : 1.2 - (end > 0.22 ? 0.12 : 0) + (end < 0.22 && end > 0.04 ? 0 : 0);
      prof.push(new THREE.Vector2(Math.max(0.3, r), x));
    }
    prof.unshift(new THREE.Vector2(0.001, 0));
    prof.push(new THREE.Vector2(0.001, LEN));
    const geo = new THREE.LatheGeometry(prof.map((p) => p.clone().multiplyScalar(MM)), 28);
    geo.rotateZ(-Math.PI / 2);
    geo.translate(((4 * PITCH - LEN) / 2) * MM, Y * MM, 0);
    const mat = new THREE.MeshPhysicalMaterial({ map: bandTexture(ohms), roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.35 });
    return { geo, mat };
  }, [ohms]);
  const s = 4 * PITCH;
  return (
    <group>
      <mesh geometry={geo} material={mat} castShadow />
      <Lead points={[[0, IN_HOLE, 0], [0, Y - 0.6, 0], [0.6, Y, 0], [(s - LEN) / 2 + 0.2, Y, 0]]} />
      <Lead points={[[s, IN_HOLE, 0], [s, Y - 0.6, 0], [s - 0.6, Y, 0], [(s + LEN) / 2 - 0.2, Y, 0]]} />
    </group>
  );
}
