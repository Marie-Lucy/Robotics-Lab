"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { MM, PITCH } from "../shared/units";
import { steel } from "../shared/materials";
import { IN_HOLE, Lead } from "./common";

/**
 * 9 mm rotary potentiometer (10 kΩ): blue-grey body standing behind its three
 * legs (5.08 mm apart), steel bushing and a knurled knob. `pos` 0…1 turns the
 * knob through 270°.
 */
export function Potentiometer({ pos = 0.5 }: { pos?: number }) {
  const cx = 2 * PITCH;
  const bz = -4.2; // body sits behind the legs (towards row a)
  const geo = useMemo(() => {
    // knob: cylinder with ridges and a pointer line
    const s = new THREE.Shape();
    const n = 24;
    for (let i = 0; i <= n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2;
      const r = i % 2 ? 3.0 : 3.25;
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: 5, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.3, bevelSegments: 2 });
    g.rotateX(-Math.PI / 2);
    g.scale(MM, MM, MM);
    return g;
  }, []);
  const mats = useMemo(
    () => ({
      body: new THREE.MeshStandardMaterial({ color: "#2b4f8a", roughness: 0.5 }),
      knob: new THREE.MeshStandardMaterial({ color: "#1e2025", roughness: 0.55 }),
      mark: new THREE.MeshBasicMaterial({ color: "#f2f2f2" }),
    }),
    [],
  );
  const angle = (0.75 - pos * 1.5) * Math.PI; // 270° of travel, 0 = full anticlockwise
  return (
    <group>
      <mesh position={[cx * MM, 5.4 * MM, bz * MM]} material={mats.body} castShadow>
        <boxGeometry args={[9.8 * MM, 7 * MM, 9.5 * MM]} />
      </mesh>
      <mesh position={[cx * MM, 9.6 * MM, bz * MM]} material={steel()} castShadow>
        <cylinderGeometry args={[2.1 * MM, 2.1 * MM, 1.6 * MM, 24]} />
      </mesh>
      <group position={[cx * MM, 10.2 * MM, bz * MM]} rotation-y={angle}>
        <mesh geometry={geo} material={mats.knob} castShadow />
        <mesh position={[0, 5.32 * MM, -1.7 * MM]} material={mats.mark}>
          <boxGeometry args={[0.5 * MM, 0.05 * MM, 2.4 * MM]} />
        </mesh>
      </group>
      {[0, 2, 4].map((k) => (
        <Lead key={k} points={[[k * PITCH, IN_HOLE, 0], [k * PITCH, 1.4, 0], [k * PITCH, 2.4, -1.2], [k * PITCH, 2.4, bz + 3]]} radius={0.35} material={steel()} />
      ))}
    </group>
  );
}
