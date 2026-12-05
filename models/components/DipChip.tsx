"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { MM, PITCH } from "../shared/units";
import { blackPlastic, epoxy, tin } from "../shared/materials";
import { chipMarking } from "../shared/canvas";

/**
 * Dual in-line package (0.3" wide) sitting in a turned-pin socket.
 * Origin: package centre on the board top. Long axis along x.
 * Pin 1 is on the notch end; `notch` picks which end (+x or -x).
 */
export function DipChip({
  pins = 28,
  marking,
  notch = "-x",
  socket = true,
}: {
  pins?: number;
  marking: string[];
  notch?: "-x" | "+x";
  socket?: boolean;
}) {
  const perSide = pins / 2;
  const bodyLen = perSide * PITCH; // 28 pins: 35.56 mm, inside the JEDEC range for a 0.3 in DIP-28
  const bodyW = 7.1;
  const bodyH = 3.3;
  const lift = socket ? 2.6 : 0.6;
  const legRef = useRef<THREE.InstancedMesh>(null);

  const top = useMemo(() => chipMarking(bodyLen, bodyW, marking), [bodyLen, marking]);
  const bodyMats = useMemo(() => {
    const side = epoxy();
    const topMat = new THREE.MeshStandardMaterial({ map: top, roughness: 0.6 });
    // box face order: +x, -x, +y, -y, +z, -z
    return [side, side, topMat, side, side, side];
  }, [top]);

  const legGeo = useMemo(() => {
    // gull leg: shoulder out from the body then straight down
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0.9, 0);
    shape.lineTo(0.9, -(lift + 1.2));
    shape.lineTo(0.65, -(lift + 1.2));
    shape.lineTo(0.65, -0.25);
    shape.lineTo(0, -0.25);
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false });
    g.translate(0, 0, -0.25);
    g.scale(MM, MM, MM);
    return g;
  }, [lift]);

  useLayoutEffect(() => {
    const m = legRef.current;
    if (!m) return;
    const mat = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3(1, 1, 1);
    let i = 0;
    for (const side of [-1, 1]) {
      for (let k = 0; k < perSide; k++) {
        const x = (k - (perSide - 1) / 2) * PITCH * MM;
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), side > 0 ? -Math.PI / 2 : Math.PI / 2);
        mat.compose(new THREE.Vector3(x, (lift + 1.4) * MM, side * (bodyW / 2) * MM), q, s);
        m.setMatrixAt(i++, mat);
      }
    }
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [perSide, lift]);

  const notchX = (notch === "-x" ? -1 : 1) * (bodyLen / 2) * MM;

  return (
    <group>
      {socket && (
        <group>
          <mesh position={[0, 1.3 * MM, 0]} material={blackPlastic()} castShadow receiveShadow>
            <boxGeometry args={[(bodyLen + 1.4) * MM, 2.6 * MM, 10.1 * MM]} />
          </mesh>
          {/* socket's open centre window */}
          <mesh position={[0, 2.62 * MM, 0]}>
            <boxGeometry args={[(bodyLen - 4) * MM, 0.02 * MM, 3.2 * MM]} />
            <meshStandardMaterial color="#060607" roughness={1} />
          </mesh>
        </group>
      )}
      <mesh position={[0, (lift + bodyH / 2) * MM, 0]} material={bodyMats} castShadow receiveShadow>
        <boxGeometry args={[bodyLen * MM, bodyH * MM, bodyW * MM]} />
      </mesh>
      {/* pin-1 notch: a half-round dimple at one end */}
      <mesh position={[notchX, (lift + bodyH + 0.001) * MM, 0]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[1.0 * MM, 20, notch === "-x" ? -Math.PI / 2 : Math.PI / 2, Math.PI]} />
        <meshStandardMaterial color="#09090a" roughness={0.9} />
      </mesh>
      <instancedMesh ref={legRef} args={[legGeo, tin(), pins]} castShadow />
    </group>
  );
}
