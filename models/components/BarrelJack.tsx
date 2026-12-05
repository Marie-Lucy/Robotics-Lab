"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { MM } from "../shared/units";
import { blackPlastic, steel } from "../shared/materials";

/**
 * 2.1 mm DC barrel jack (PJ-002A style). Origin: footprint centre on the
 * board top. The plug opening faces -x.
 */
export function BarrelJack({ len = 13.3, width = 8.9, height = 11 }: { len?: number; width?: number; height?: number }) {
  const body = useMemo(() => {
    // Profile in the y-z plane: flat bottom, rounded top around the barrel.
    const s = new THREE.Shape();
    const hw = width / 2;
    const r = hw;
    s.moveTo(-hw, 0);
    s.lineTo(hw, 0);
    s.lineTo(hw, height - r);
    s.absarc(0, height - r, r, 0, Math.PI, false);
    s.lineTo(-hw, 0);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: len,
      bevelEnabled: true,
      bevelSize: 0.3,
      bevelThickness: 0.3,
      bevelSegments: 2,
      curveSegments: 24,
    });
    g.rotateY(-Math.PI / 2);
    g.translate(len / 2, 0, 0);
    g.scale(MM, MM, MM);
    return g;
  }, [len, width, height]);

  const hole = useMemo(() => new THREE.MeshStandardMaterial({ color: "#050506", roughness: 1 }), []);
  const cy = (height - width / 2) * MM;

  return (
    <group>
      <mesh geometry={body} material={blackPlastic()} castShadow receiveShadow />
      {/* opening (5.5 mm) and centre pin (2.0 mm) */}
      <mesh position={[(-len / 2 - 0.31) * MM, cy, 0]} rotation-z={Math.PI / 2} material={hole}>
        <cylinderGeometry args={[2.85 * MM, 2.85 * MM, 0.1 * MM, 32]} />
      </mesh>
      <mesh position={[(-len / 2 + 1) * MM, cy, 0]} rotation-z={Math.PI / 2} material={steel()}>
        <cylinderGeometry args={[1.0 * MM, 1.0 * MM, 2.6 * MM, 20]} />
      </mesh>
    </group>
  );
}
