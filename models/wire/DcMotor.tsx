"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { MM, PITCH } from "../shared/units";
import { steel } from "../shared/materials";
import { BB_SIZE } from "@/sim/breadboard";
import { IN_HOLE } from "./common";

/**
 * Hobby "130" DC motor lying on the bench in front of the breadboard:
 * steel can with flat sides, white end cap with two terminals, and a
 * striped disc on the shaft so you can see it spin. Its red and black
 * leads run up to the two holes (leg 0 = red, leg 1 = black, 2 holes apart).
 * `reach`: mm from leg 0 to the breadboard's front edge.
 */
const BENCH = -BB_SIZE.h; // bench height in part-local mm

function leadCurve(from: THREE.Vector3, to: THREE.Vector3) {
  const up = new THREE.Vector3(0, 1, 0);
  const top = to.clone().addScaledVector(up, 7 * MM);
  const mid = from.clone().lerp(top, 0.5).addScaledVector(up, 6 * MM);
  return new THREE.CatmullRomCurve3([from, from.clone().addScaledVector(up, 3 * MM), mid, top, to.clone().addScaledVector(up, 1 * MM)], false, "centripetal");
}

export function motorLeadCurves(reach: number) {
  return [0, 1].map((k) => {
    const term = new THREE.Vector3((PITCH + (k ? 2.6 : -2.6)) * MM, (BENCH + 7.5) * MM, (reach + 3.2) * MM);
    return leadCurve(term, new THREE.Vector3(2 * PITCH * k * MM, 0, 0));
  });
}

export function DcMotor({ speed = 0, reach = 10 }: { speed?: number; reach?: number }) {
  const disc = useRef<THREE.Group>(null);
  const { can, leads, discTex } = useMemo(() => {
    // can cross-section: circle of 10 mm radius with flats at ±7.5 mm
    const s = new THREE.Shape();
    const r = 10;
    const f = 7.5;
    const a = Math.asin(f / r);
    s.absarc(0, 0, r, -a, a, false);
    s.absarc(0, 0, r, Math.PI - a, Math.PI + a, false);
    s.closePath();
    const can = new THREE.ExtrudeGeometry(s, { depth: 25, bevelEnabled: true, bevelSize: 0.4, bevelThickness: 0.4, bevelSegments: 2, curveSegments: 32 });
    can.scale(MM, MM, MM);
    const curves = motorLeadCurves(reach);
    const leads = curves.map((c) => new THREE.TubeGeometry(c, 40, 0.55 * MM, 8, false));
    const cv = document.createElement("canvas");
    cv.width = cv.height = 128;
    const g = cv.getContext("2d")!;
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? "#f2f2ee" : "#C47A45";
      g.beginPath();
      g.moveTo(64, 64);
      g.arc(64, 64, 64, (i * Math.PI) / 4, ((i + 1) * Math.PI) / 4);
      g.fill();
    }
    const discTex = new THREE.CanvasTexture(cv);
    discTex.colorSpace = THREE.SRGBColorSpace;
    return { can, leads, discTex };
  }, [reach]);
  useFrame((_, dt) => {
    if (disc.current) disc.current.rotation.z -= Math.min(dt, 1 / 20) * speed * 40;
  });
  const z0 = reach + 4; // can starts here (towards the viewer)
  const y = BENCH + 7.9;
  return (
    <group>
      {/* the can lies with its axis along +z, flats down and up */}
      <group position={[PITCH * MM, y * MM, z0 * MM]}>
        <mesh geometry={can} material={steel()} castShadow receiveShadow />
      </group>
      {/* white end cap with terminals (towards the breadboard) */}
      <mesh position={[PITCH * MM, y * MM, (z0 - 0.9) * MM]} castShadow>
        <boxGeometry args={[17 * MM, 13 * MM, 2.2 * MM]} />
        <meshStandardMaterial color="#efece4" roughness={0.6} />
      </mesh>
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[(PITCH + sx * 2.6) * MM, (BENCH + 7.5) * MM, (reach + 2.8) * MM]} material={steel()}>
          <boxGeometry args={[1.6 * MM, 2.5 * MM, 1.2 * MM]} />
        </mesh>
      ))}
      {/* shaft and striped disc at the far end */}
      <mesh position={[PITCH * MM, y * MM, (z0 + 27) * MM]} rotation-x={Math.PI / 2} material={steel()}>
        <cylinderGeometry args={[1 * MM, 1 * MM, 5 * MM, 12]} />
      </mesh>
      <group ref={disc} position={[PITCH * MM, y * MM, (z0 + 29.5) * MM]}>
        <mesh castShadow>
          <circleGeometry args={[9 * MM, 40]} />
          <meshStandardMaterial map={discTex} roughness={0.5} side={THREE.DoubleSide} />
        </mesh>
      </group>
      {leads.map((g, i) => (
        <mesh key={i} geometry={g} castShadow>
          <meshStandardMaterial color={i ? "#1b1c20" : "#d42a24"} roughness={0.5} />
        </mesh>
      ))}
      {/* tinned tips into the holes */}
      {[0, 2].map((k) => (
        <mesh key={k} position={[k * PITCH * MM, (IN_HOLE / 2 + 0.5) * MM, 0]} material={steel()}>
          <cylinderGeometry args={[0.35 * MM, 0.35 * MM, 3.5 * MM, 6]} />
        </mesh>
      ))}
    </group>
  );
}
