"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { MM } from "../shared/units";
import { makeCanvas, toTexture, SILK_FONT } from "../shared/canvas";
import { nickel, steel } from "../shared/materials";

/** Lid with brushed grain and laser-etched text, drawn once per text. */
const lidCache = new Map<string, THREE.Material>();
function lidMaterial(w: number, d: number, lines: string[]) {
  const key = `${w}x${d}:${lines.join("|")}`;
  const hit = lidCache.get(key);
  if (hit) return hit;
  const s = 30;
  const { c, ctx } = makeCanvas(w * s, d * s);
  ctx.fillStyle = "#c9ccd1";
  ctx.fillRect(0, 0, c.width, c.height);
  // brushed grain (fixed pseudo-random sequence so it never changes between renders)
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = `rgba(0,0,0,${rnd() * 0.05})`;
    ctx.fillRect(0, rnd() * c.height, c.width, 1);
  }
  ctx.fillStyle = "rgba(55,58,64,0.85)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lh = Math.min(c.height / (lines.length + 1.5), c.width / 9);
  lines.forEach((l, i) => {
    ctx.font = `${i === 0 ? 700 : 600} ${lh * (i === 0 ? 0.8 : 0.6)}px ${SILK_FONT}`;
    ctx.fillText(l, c.width / 2, c.height / 2 + (i - (lines.length - 1) / 2) * lh, c.width * 0.88);
  });
  const m = new THREE.MeshStandardMaterial({ map: toTexture(c), metalness: 1, roughness: 0.34 });
  lidCache.set(key, m);
  return m;
}

/** Stamped steel RF shield (Wi-Fi modules). Optional laser-etched text on the lid. */
export function ShieldCan({ w, d, h, lines = [] }: { w: number; d: number; h: number; lines?: string[] }) {
  const text = lines.join("\n");
  const top = useMemo(() => (text ? lidMaterial(w, d, text.split("\n")) : steel()), [w, d, text]);
  const mats = useMemo(() => {
    const side = steel();
    return [side, side, top, side, side, side];
  }, [top]);
  return (
    <mesh position={[0, (h / 2) * MM, 0]} material={mats} castShadow receiveShadow>
      <boxGeometry args={[w * MM, h * MM, d * MM]} />
    </mesh>
  );
}

/** Processor under a nickel heat spreader, on a dark substrate (Pi 4 SoC). */
export function HeatSpreaderChip({ size = 15, lid = 13 }: { size?: number; lid?: number }) {
  const substrate = useMemo(() => new THREE.MeshStandardMaterial({ color: "#2a2d2a", roughness: 0.6 }), []);
  const lidGeo = useMemo(() => {
    const s = new THREE.Shape();
    const r = 1.2;
    const h = lid / 2;
    s.moveTo(-h + r, -h);
    s.lineTo(h - r, -h);
    s.quadraticCurveTo(h, -h, h, -h + r);
    s.lineTo(h, h - r);
    s.quadraticCurveTo(h, h, h - r, h);
    s.lineTo(-h + r, h);
    s.quadraticCurveTo(-h, h, -h, h - r);
    s.lineTo(-h, -h + r);
    s.quadraticCurveTo(-h, -h, -h + r, -h);
    const g = new THREE.ExtrudeGeometry(s, { depth: 1.0, bevelEnabled: true, bevelSize: 0.35, bevelThickness: 0.35, bevelSegments: 3 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0.35 + 0.9, 0);
    g.scale(MM, MM, MM);
    return g;
  }, [lid]);
  return (
    <group>
      <mesh position={[0, 0.45 * MM, 0]} material={substrate} castShadow receiveShadow>
        <boxGeometry args={[size * MM, 0.9 * MM, size * MM]} />
      </mesh>
      <mesh geometry={lidGeo} material={nickel()} castShadow receiveShadow />
    </group>
  );
}

/** Small SMD power inductor: dark grey block with a printed value. */
export function Inductor({ w = 4, d = 4, h = 2 }: { w?: number; d?: number; h?: number }) {
  return (
    <mesh position={[0, (h / 2) * MM, 0]} castShadow receiveShadow>
      <boxGeometry args={[w * MM, h * MM, d * MM]} />
      <meshStandardMaterial color="#3a3c40" roughness={0.75} />
    </mesh>
  );
}

/** Tiny ceramic SMD crystal (3.2 × 2.5 mm) with a metal lid. */
export function SmdCrystal({ w = 3.2, d = 2.5 }: { w?: number; d?: number }) {
  return (
    <group>
      <mesh position={[0, 0.3 * MM, 0]} castShadow>
        <boxGeometry args={[w * MM, 0.6 * MM, d * MM]} />
        <meshStandardMaterial color="#c9b48a" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.7 * MM, 0]} material={steel()} castShadow>
        <boxGeometry args={[(w - 0.3) * MM, 0.2 * MM, (d - 0.3) * MM]} />
      </mesh>
    </group>
  );
}
