"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { MM } from "../shared/units";
import { IN_HOLE, Lead } from "./common";

/**
 * 5 mm through-hole LED: tinted epoxy dome with a flange (flat on the
 * cathode side), the die on its anvil inside, and two legs 2.54 mm apart.
 * Leg 0 = anode (the longer leg, bent), leg 1 = cathode.
 * `brightness` 0…1.5 drives the glow (1 = 20 mA).
 */
const H = 4.5; // flange height above the breadboard
const R = 2.5;

export function Led({ color, brightness = 0 }: { color: string; brightness?: number }) {
  const { dome, flange, tint } = useMemo(() => {
    const prof: THREE.Vector2[] = [new THREE.Vector2(0, 0), new THREE.Vector2(R, 0), new THREE.Vector2(R, 5.6)];
    for (let i = 1; i <= 12; i++) {
      const a = (i / 12) * (Math.PI / 2);
      prof.push(new THREE.Vector2(R * Math.cos(a), 5.6 + R * Math.sin(a)));
    }
    const dome = new THREE.LatheGeometry(
      prof.map((p) => p.multiplyScalar(MM)),
      32,
    );
    // flange ring with the flat on the cathode side (+x)
    const flange = new THREE.ExtrudeGeometry(
      (() => {
        const sh = new THREE.Shape();
        const a = Math.acos(2.5 / 2.95);
        sh.moveTo(2.5, -2.95 * Math.sin(a));
        sh.absarc(0, 0, 2.95, -a, -Math.PI * 2 + a, true);
        sh.lineTo(2.5, -2.95 * Math.sin(a));
        return sh;
      })(),
      { depth: 1, bevelEnabled: false, curveSegments: 32 },
    );
    flange.rotateX(-Math.PI / 2);
    flange.scale(MM, MM, MM);
    const tint = new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.25);
    return { dome, flange, tint };
  }, [color]);
  // bloom threshold is 1.1; full brightness glows strongly
  const glow = Math.max(0, brightness);
  const epoxyMat = (
    <meshPhysicalMaterial
      color={tint}
      roughness={0.08}
      transparent
      opacity={0.82}
      clearcoat={1}
      clearcoatRoughness={0.05}
      emissive={color}
      emissiveIntensity={glow > 0.01 ? 0.6 + glow * 7 : 0}
    />
  );

  const cx = 1.27;
  return (
    <group>
      <group position={[cx * MM, H * MM, 0]}>
        <mesh geometry={dome} castShadow>
          {epoxyMat}
        </mesh>
        <mesh geometry={flange}>{epoxyMat}</mesh>
        {/* die and anvil inside */}
        <mesh position={[0.35 * MM, 3.4 * MM, 0]}>
          <boxGeometry args={[0.9 * MM, 0.9 * MM, 0.9 * MM]} />
          <meshStandardMaterial color="#b9bdc4" metalness={0.9} roughness={0.4} emissive={color} emissiveIntensity={glow > 0.01 ? 2 + glow * 14 : 0} />
        </mesh>
        <mesh position={[-0.45 * MM, 2.6 * MM, 0]}>
          <boxGeometry args={[0.5 * MM, 2.6 * MM, 0.5 * MM]} />
          <meshStandardMaterial color="#b9bdc4" metalness={0.9} roughness={0.35} />
        </mesh>
      </group>
      {glow > 0.05 && <pointLight position={[cx * MM, (H + 6) * MM, 0]} color={color} intensity={glow * 0.18} distance={1.2} decay={2} />}
      {/* anode: the long leg, with a small kink */}
      <Lead points={[[0, IN_HOLE, 0], [0, 1.6, 0], [0.5, 2.4, 0], [0.5, 3.3, 0], [cx - 0.6, H + 0.2, 0]]} />
      <Lead points={[[2.54, IN_HOLE, 0], [2.54, 3.2, 0], [cx + 0.6, H + 0.2, 0]]} />
    </group>
  );
}
