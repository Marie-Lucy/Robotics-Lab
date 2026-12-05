"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { MM } from "../shared/units";
import { makeCanvas, toTexture, SILK_FONT } from "../shared/canvas";
import { BB_HOLES, BB_PITCH, BB_SIZE, RAILS, RAIL_COLS, ROW_LETTERS, holeXY } from "@/sim/breadboard";
import { BENCH_Y, BB_TOP } from "./common";

/**
 * Half-size solderless breadboard (400 tie points), modelled in mm:
 * 82.5 × 54.6 × 8.5 mm white ABS block with a centre channel, square holes
 * on a 2.54 mm grid, printed row letters, column numbers and rail stripes.
 * Origin: board centre. Scene −z is the board's back (rows a, top rails).
 */
const CHANNEL = 2.6; // mm, width of the centre channel
const PX = 14; // texture pixels per mm

function topTexture() {
  const W = BB_SIZE.w;
  const D = BB_SIZE.d;
  const { c, ctx } = makeCanvas(W * PX, D * PX);
  const X = (x: number) => (x + W / 2) * PX;
  const Y = (y: number) => (D / 2 - y) * PX; // board y (back) → canvas up
  ctx.fillStyle = "#e9e7e1";
  ctx.fillRect(0, 0, c.width, c.height);
  // very faint moulding speckle
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 2500; i++) {
    ctx.fillStyle = `rgba(0,0,0,${rnd() * 0.025})`;
    ctx.fillRect(rnd() * c.width, rnd() * c.height, 2, 2);
  }
  // rail stripes: red along the + rails, blue along the − rails, outside each pair
  const stripe = (y: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(X(-36.5), Y(y) - 0.25 * PX, 73 * PX, 0.5 * PX);
  };
  stripe(holeXY(1, 8).y + 1.75, "#d8262b");
  stripe(holeXY(1, 7).y - 1.75, "#2457c5");
  stripe(holeXY(1, -8).y + 1.75, "#2457c5");
  stripe(holeXY(1, -9).y - 1.75, "#d8262b");
  // holes: dark square openings with a hint of the metal clip inside
  const s = 1.0 * PX;
  for (const h of BB_HOLES) {
    const x = X(h.x);
    const y = Y(h.y);
    ctx.fillStyle = "#cfcdc6";
    ctx.fillRect(x - s * 0.72, y - s * 0.72, s * 1.44, s * 1.44);
    ctx.fillStyle = "#1c1d20";
    ctx.fillRect(x - s / 2, y - s / 2, s, s);
    ctx.fillStyle = "#8d9096";
    ctx.fillRect(x - s * 0.32, y - s * 0.08, s * 0.64, s * 0.16);
  }
  // labels
  ctx.fillStyle = "#55575c";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 ${1.5 * PX}px ${SILK_FONT}`;
  ROW_LETTERS.forEach((L, i) => {
    const r = [5, 4, 3, 2, 1, -2, -3, -4, -5, -6][i];
    const y = Y(holeXY(1, r).y);
    ctx.fillText(L, X(holeXY(1, r).x - 2.6), y);
    ctx.fillText(L, X(holeXY(30, r).x + 2.6), y);
  });
  ctx.font = `600 ${1.3 * PX}px ${SILK_FONT}`;
  for (let col = 1; col <= 30; col++) {
    if (col !== 1 && col % 5 !== 0) continue;
    const x = X(holeXY(col, 0).x);
    ctx.fillText(String(col), x, Y(holeXY(col, 5).y + 2.25));
    ctx.fillText(String(col), x, Y(holeXY(col, -6).y - 2.25));
  }
  ctx.font = `700 ${2.0 * PX}px ${SILK_FONT}`;
  for (const rail of RAILS) {
    const y = Y(holeXY(1, rail.r).y);
    ctx.fillStyle = rail.sign === "+" ? "#d8262b" : "#2457c5";
    ctx.fillText(rail.sign === "+" ? "+" : "−", X(holeXY(RAIL_COLS[0], 0).x - 3.2), y);
    ctx.fillText(rail.sign === "+" ? "+" : "−", X(holeXY(RAIL_COLS[RAIL_COLS.length - 1], 0).x + 3.2), y);
  }
  const t = toTexture(c);
  t.anisotropy = 8;
  return t;
}

/** A top face for one half of the block, with UVs cut from the shared texture. */
function topHalf(z0: number, z1: number) {
  const W = BB_SIZE.w;
  const D = BB_SIZE.d;
  const g = new THREE.PlaneGeometry(W * MM, (z1 - z0) * MM);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, ((z0 + z1) / 2) * MM);
  const uv = g.getAttribute("uv");
  const pos = g.getAttribute("position");
  for (let i = 0; i < uv.count; i++) {
    const x = pos.getX(i) / MM;
    const z = pos.getZ(i) / MM;
    uv.setXY(i, (x + W / 2) / W, 1 - (z + D / 2) / D);
  }
  return g;
}

export function Breadboard(props: React.ComponentProps<"group">) {
  const { tex, mats, geos } = useMemo(() => {
    const tex = topTexture();
    const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const body = new THREE.MeshStandardMaterial({ color: "#e3e1da", roughness: 0.66 });
    const D = BB_SIZE.d;
    const H = BB_SIZE.h;
    const half = (D - CHANNEL) / 2;
    return {
      tex,
      mats: { top, body },
      geos: {
        block: new THREE.BoxGeometry(BB_SIZE.w * MM, H * MM, half * MM),
        base: new THREE.BoxGeometry(BB_SIZE.w * MM, (H - 3) * MM, CHANNEL * MM),
        tops: [topHalf(-D / 2, -CHANNEL / 2), topHalf(CHANNEL / 2, D / 2)],
        half,
      },
    };
  }, []);
  void tex;
  const H = BB_SIZE.h;
  const mid = (BENCH_Y + H / 2) * MM;
  const zHalf = ((CHANNEL + geos.half) / 2) * MM;
  return (
    <group {...props}>
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={geos.block} material={mats.body} position={[0, mid, s * zHalf]} castShadow receiveShadow />
      ))}
      <mesh geometry={geos.base} material={mats.body} position={[0, (BENCH_Y + (H - 3) / 2) * MM, 0]} receiveShadow />
      {geos.tops.map((g, i) => (
        <mesh key={i} geometry={g} material={mats.top} position-y={(BB_TOP + 0.03) * MM} receiveShadow />
      ))}
    </group>
  );
}

/** Scene position (relative to the breadboard centre) of a hole's opening. */
export function bbHolePos(x: number, y: number, out = new THREE.Vector3()) {
  return out.set(x * MM, BB_TOP * MM, -y * MM);
}
export { BB_PITCH };
