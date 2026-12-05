"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { MM, PITCH } from "../shared/units";
import { blackPlastic, gold } from "../shared/materials";
import { BB_SIZE } from "@/sim/breadboard";

/**
 * SG90 micro servo standing on the bench in front of the breadboard:
 * translucent blue case (22.5 × 12.2 × 22.7 mm plus mounting tabs), output
 * spline with a white single-arm horn, and its brown/red/orange cable ending
 * in a 3-pin header plugged into the holes. The horn turns at about
 * 60° per 0.1 s, the SG90's rated speed.
 */
const BENCH = -BB_SIZE.h;

export function Servo({ angle = 90, reach = 10, active = false }: { angle?: number; reach?: number; active?: boolean }) {
  const horn = useRef<THREE.Group>(null);
  const cur = useRef(angle);
  const { cables, hornGeo } = useMemo(() => {
    const start = new THREE.Vector3(PITCH * MM, (BENCH + 4) * MM, (reach + 9) * MM);
    const cables = [0, 1, 2].map((k) => {
      const off = (k - 1) * 1.0 * MM;
      const end = new THREE.Vector3((k * PITCH) * MM, 9 * MM, 0);
      const pts = [
        start.clone().add(new THREE.Vector3(off, 0, 0)),
        start.clone().add(new THREE.Vector3(off, 1.5 * MM, -6 * MM)),
        new THREE.Vector3(PITCH * MM + off, 14 * MM, (reach - 4) * MM),
        end.clone().add(new THREE.Vector3(0, 8 * MM, 2 * MM)),
        end,
      ];
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "centripetal"), 48, 0.5 * MM, 8, false);
    });
    const s = new THREE.Shape();
    s.absarc(0, 0, 3.4, Math.PI / 2, (3 * Math.PI) / 2, false);
    s.lineTo(16, -1.6);
    s.absarc(16, 0, 1.6, -Math.PI / 2, Math.PI / 2, false);
    s.lineTo(0, 3.4);
    const hornGeo = new THREE.ExtrudeGeometry(s, { depth: 1.4, bevelEnabled: false, curveSegments: 16 });
    hornGeo.rotateX(-Math.PI / 2);
    hornGeo.scale(MM, MM, MM);
    return { cables, hornGeo };
  }, [reach]);
  useFrame((_, dt) => {
    if (!active) return;
    const step = 600 * Math.min(dt, 1 / 20); // degrees per second
    const d = angle - cur.current;
    cur.current += Math.sign(d) * Math.min(Math.abs(d), step);
    if (horn.current) horn.current.rotation.y = THREE.MathUtils.degToRad(cur.current - 90);
  });
  const cx = PITCH;
  const bz = reach + 18; // case centre
  const caseMat = useMemo(() => new THREE.MeshPhysicalMaterial({ color: "#2f63c9", roughness: 0.35, transparent: true, opacity: 0.88, clearcoat: 0.5 }), []);
  return (
    <group>
      <mesh position={[cx * MM, (BENCH + 11.35) * MM, bz * MM]} material={caseMat} castShadow receiveShadow>
        <boxGeometry args={[22.5 * MM, 22.7 * MM, 12.2 * MM]} />
      </mesh>
      <mesh position={[cx * MM, (BENCH + 16.6) * MM, bz * MM]} material={caseMat} castShadow>
        <boxGeometry args={[32.2 * MM, 2.5 * MM, 12.2 * MM]} />
      </mesh>
      <mesh position={[(cx + 5.9) * MM, (BENCH + 24.6) * MM, bz * MM]} material={caseMat} castShadow>
        <cylinderGeometry args={[5.9 * MM, 5.9 * MM, 4 * MM, 32]} />
      </mesh>
      <group ref={horn} position={[(cx + 5.9) * MM, (BENCH + 27.1) * MM, bz * MM]} rotation-y={THREE.MathUtils.degToRad(angle - 90)}>
        <mesh geometry={hornGeo} castShadow>
          <meshStandardMaterial color="#f4f3ef" roughness={0.5} />
        </mesh>
        <mesh position-y={0.8 * MM}>
          <cylinderGeometry args={[1 * MM, 1 * MM, 0.6 * MM, 12]} />
          <meshStandardMaterial color="#c9ccd1" metalness={1} roughness={0.3} />
        </mesh>
      </group>
      {cables.map((g, i) => (
        <mesh key={i} geometry={g} castShadow>
          <meshStandardMaterial color={["#6b3a1e", "#d42a24", "#f07a1a"][i]} roughness={0.55} />
        </mesh>
      ))}
      {/* 3-pin header shell above the holes, pins into them */}
      <mesh position={[cx * MM, 4.8 * MM, 0]} material={blackPlastic()} castShadow>
        <boxGeometry args={[7.6 * MM, 8.6 * MM, 2.6 * MM]} />
      </mesh>
      {[0, 1, 2].map((k) => (
        <mesh key={k} position={[k * PITCH * MM, -0.5 * MM, 0]} material={gold()}>
          <boxGeometry args={[0.64 * MM, 2 * MM, 0.64 * MM]} />
        </mesh>
      ))}
    </group>
  );
}
