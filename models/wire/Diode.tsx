"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { MM, PITCH } from "../shared/units";
import { IN_HOLE, Lead } from "./common";

/** 1N4001 in a DO-41 package: black epoxy body 5.2 × 2.7 mm, silver cathode band at leg 1. */
const LEN = 5.2;
const Y = 2.0;

export function Diode() {
  const s = 4 * PITCH;
  const x0 = (s - LEN) / 2;
  const mats = useMemo(
    () => ({
      body: new THREE.MeshPhysicalMaterial({ color: "#151517", roughness: 0.35, clearcoat: 0.6 }),
      band: new THREE.MeshStandardMaterial({ color: "#c9ccd2", roughness: 0.4, metalness: 0.4 }),
    }),
    [],
  );
  return (
    <group>
      <mesh position={[(x0 + LEN / 2) * MM, Y * MM, 0]} rotation-z={Math.PI / 2} material={mats.body} castShadow>
        <cylinderGeometry args={[1.35 * MM, 1.35 * MM, LEN * MM, 24]} />
      </mesh>
      <mesh position={[(x0 + LEN - 0.9) * MM, Y * MM, 0]} rotation-z={Math.PI / 2} material={mats.band}>
        <cylinderGeometry args={[1.37 * MM, 1.37 * MM, 0.8 * MM, 24]} />
      </mesh>
      <Lead points={[[0, IN_HOLE, 0], [0, Y - 0.6, 0], [0.6, Y, 0], [x0 + 0.2, Y, 0]]} radius={0.4} />
      <Lead points={[[s, IN_HOLE, 0], [s, Y - 0.6, 0], [s - 0.6, Y, 0], [x0 + LEN - 0.2, Y, 0]]} radius={0.4} />
    </group>
  );
}
