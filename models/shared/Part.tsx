"use client";

import type * as THREE from "three";
import { at } from "./pcb";
import { MM } from "./units";

/**
 * A box-shaped part placed on a board using drawing coordinates (mm).
 *  x, y: centre of the footprint, lower-left board origin
 *  w, d: footprint along x and y; h: height above the board top
 */
export function BoxPart({
  x,
  y,
  w,
  d,
  h,
  z = 0,
  material,
}: {
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  z?: number;
  material: THREE.Material;
}) {
  return (
    <mesh position={at(x, y, z + h / 2)} material={material} castShadow receiveShadow>
      <boxGeometry args={[w * MM, h * MM, d * MM]} />
    </mesh>
  );
}

/** Upright cylinder (electrolytic capacitor, jack barrel...). */
export function CylPart({
  x,
  y,
  r,
  h,
  z = 0,
  material,
}: {
  x: number;
  y: number;
  r: number;
  h: number;
  z?: number;
  material: THREE.Material;
}) {
  return (
    <mesh position={at(x, y, z + h / 2)} material={material} castShadow receiveShadow>
      <cylinderGeometry args={[r * MM, r * MM, h * MM, 28]} />
    </mesh>
  );
}

/** Place children at board mm (x, y), optionally rotated about the vertical axis. */
export function At({ x, y, z = 0, r = 0, children }: { x: number; y: number; z?: number; r?: number; children: React.ReactNode }) {
  return (
    <group position={at(x, y, z)} rotation-y={r}>
      {children}
    </group>
  );
}

/** Rotations that point a connector's mouth (default -x) at a board edge. */
export const FACE = { left: 0, bottom: Math.PI / 2, right: Math.PI, top: -Math.PI / 2 } as const;
