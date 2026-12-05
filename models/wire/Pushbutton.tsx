"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { MM, PITCH } from "../shared/units";
import { steel } from "../shared/materials";
import { IN_HOLE, Lead } from "./common";

/**
 * 6 × 6 mm tactile switch straddling the centre channel: black body, steel
 * top plate with folded tabs, round plunger that moves down when pressed.
 * Legs: (0,0) (2,0) on row e, (0,−3) (2,−3) on row f.
 */
export function Pushbutton({ pressed = false, capColor = "#1d1f24" }: { pressed?: boolean; capColor?: string }) {
  const cx = PITCH; // centre between the columns
  const cz = 1.5 * PITCH; // centre over the channel (scene +z = towards row f)
  const base = 0.4;
  const mats = useMemo(
    () => ({
      body: new THREE.MeshStandardMaterial({ color: "#16171b", roughness: 0.65 }),
      cap: new THREE.MeshStandardMaterial({ color: capColor, roughness: 0.45 }),
    }),
    [capColor],
  );
  return (
    <group>
      <mesh position={[cx * MM, (base + 1.75) * MM, cz * MM]} material={mats.body} castShadow>
        <boxGeometry args={[6 * MM, 3.5 * MM, 6 * MM]} />
      </mesh>
      <mesh position={[cx * MM, (base + 3.55) * MM, cz * MM]} material={steel()} castShadow>
        <boxGeometry args={[6.1 * MM, 0.15 * MM, 6.1 * MM]} />
      </mesh>
      <mesh position={[cx * MM, (base + 3.6 + (pressed ? 0.2 : 0.75)) * MM, cz * MM]} material={mats.cap} castShadow>
        <cylinderGeometry args={[1.75 * MM, 1.75 * MM, 1.5 * MM, 28]} />
      </mesh>
      {[
        [0, 0],
        [2 * PITCH, 0],
        [0, 3 * PITCH],
        [2 * PITCH, 3 * PITCH],
      ].map(([x, z], i) => {
        // legs leave the body corners and bend out to the holes
        const bx = cx + (x < cx ? -2.6 : 2.6);
        const bz = cz + (z < cz ? -2.6 : 2.6);
        return <Lead key={i} points={[[x, IN_HOLE, z], [x, 0.3, z], [bx, base + 0.8, bz]]} radius={0.3} material={steel()} />;
      })}
    </group>
  );
}
