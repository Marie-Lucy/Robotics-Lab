"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { MM } from "../shared/units";
import { steel, whitePlastic } from "../shared/materials";

/**
 * USB Type-B receptacle. Origin: centre of the footprint on the board top.
 * The opening faces -x. Body 16 × 12 × 10.9 mm (typical through-hole USB-B).
 */
export function UsbB({ len = 16, width = 12, height = 10.9 }: { len?: number; width?: number; height?: number }) {
  const shell = useMemo(() => {
    // Square-ish profile with chamfered top corners, extruded along x.
    const s = new THREE.Shape();
    const hw = width / 2;
    const ch = 1.6;
    s.moveTo(-hw, 0);
    s.lineTo(hw, 0);
    s.lineTo(hw, height - ch);
    s.lineTo(hw - ch, height);
    s.lineTo(-hw + ch, height);
    s.lineTo(-hw, height - ch);
    s.lineTo(-hw, 0);
    // opening: 8.45 × 7.78 mm with chamfered top, the standard B plug face
    const o = new THREE.Path();
    const ow = 8.45 / 2;
    const ob = 1.4;
    const ot = ob + 7.78;
    o.moveTo(-ow, ob);
    o.lineTo(ow, ob);
    o.lineTo(ow, ot - 1.4);
    o.lineTo(ow - 1.4, ot);
    o.lineTo(-ow + 1.4, ot);
    o.lineTo(-ow, ot - 1.4);
    o.lineTo(-ow, ob);
    s.holes.push(o);
    const g = new THREE.ExtrudeGeometry(s, { depth: 1.2, bevelEnabled: false });
    g.rotateY(-Math.PI / 2);
    g.translate(-len / 2 + 1.2, 0, 0);
    g.scale(MM, MM, MM);
    return g;
  }, [len, width, height]);

  const dark = useMemo(() => new THREE.MeshStandardMaterial({ color: "#1a1b1e", roughness: 0.9 }), []);

  return (
    <group>
      {/* front face ring */}
      <mesh geometry={shell} material={steel()} castShadow />
      {/* main body behind the face */}
      <mesh position={[0.6 * MM, (height / 2) * MM, 0]} material={steel()} castShadow receiveShadow>
        <boxGeometry args={[(len - 1.2) * MM, height * MM, width * MM]} />
      </mesh>
      {/* dark cavity */}
      <mesh position={[(-len / 2 + 2.4) * MM, (1.4 + 3.89) * MM, 0]} material={dark}>
        <boxGeometry args={[2.4 * MM, 7.6 * MM, 8.3 * MM]} />
      </mesh>
      {/* white plastic tongue with contacts */}
      <mesh position={[(-len / 2 + 3.6) * MM, (1.4 + 3.9) * MM, 0]} material={whitePlastic()}>
        <boxGeometry args={[5 * MM, 2.6 * MM, 5.4 * MM]} />
      </mesh>
      {/* stamped seam lines on top */}
      {[-0.3, 0.3].map((f) => (
        <mesh key={f} position={[f * len * MM, (height + 0.02) * MM, 0]} material={dark}>
          <boxGeometry args={[0.25 * MM, 0.02 * MM, (width - 3.2) * MM]} />
        </mesh>
      ))}
    </group>
  );
}
