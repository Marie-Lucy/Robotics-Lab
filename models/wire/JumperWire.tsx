"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { MM } from "../shared/units";
import { blackPlastic, gold } from "../shared/materials";

/**
 * Male–male jumper wire: two black Dupont housings standing in the holes,
 * joined by a soft arc of coloured insulation (a TubeGeometry). Ends are
 * scene-space points at the hole openings.
 */
export const WIRE_COLORS: Record<string, string> = {
  red: "#d42a24",
  black: "#1b1c20",
  yellow: "#f0c419",
  green: "#2f9e44",
  blue: "#2a62d6",
  orange: "#f07a1a",
  white: "#eeeeea",
  purple: "#7d4cc9",
};

const HOUSING = 9; // mm tall plastic shell above the hole
const UP = new THREE.Vector3(0, 1, 0);

/** The insulation's centre line; flow dots ride along it too. */
export function wireCurve(a: THREE.Vector3, b: THREE.Vector3) {
  const a1 = a.clone().addScaledVector(UP, HOLD_TOP);
  const b1 = b.clone().addScaledVector(UP, HOLD_TOP);
  const dist = a.distanceTo(b);
  const lift = (5 + 1.6 * Math.sqrt(dist / MM)) * MM;
  const mid = a1.clone().add(b1).multiplyScalar(0.5).addScaledVector(UP, lift);
  const pts = [a1, a1.clone().addScaledVector(UP, lift * 0.45), mid, b1.clone().addScaledVector(UP, lift * 0.45), b1];
  return new THREE.CatmullRomCurve3(pts, false, "centripetal");
}
const HOLD_TOP = (HOUSING - 0.5) * MM;

let housingGeo: THREE.BoxGeometry | null = null;
let pinGeo: THREE.BoxGeometry | null = null;
/** See-through ends for a ghost (preview) wire, so it never looks plugged in. */
const ghostEnd = new THREE.MeshBasicMaterial({ color: "#1d2733", transparent: true, opacity: 0.3, depthWrite: false });

export function JumperWire({
  a,
  b,
  color,
  ghost = false,
  highlight = false,
}: {
  a: THREE.Vector3;
  b: THREE.Vector3;
  color: string;
  ghost?: boolean;
  highlight?: boolean;
}) {
  housingGeo ??= new THREE.BoxGeometry(2.5 * MM, HOUSING * MM, 2.5 * MM).translate(0, (HOUSING / 2) * MM, 0);
  pinGeo ??= new THREE.BoxGeometry(0.64 * MM, 3 * MM, 0.64 * MM).translate(0, -1 * MM, 0);
  const { tube, mat } = useMemo(() => {
    const curve = wireCurve(a, b);
    const tube = new THREE.TubeGeometry(curve, Math.max(24, Math.round(curve.getLength() / (1.5 * MM))), 0.75 * MM, 10, false);
    const hex = WIRE_COLORS[color] ?? color;
    const mat = new THREE.MeshPhysicalMaterial({
      color: hex,
      roughness: 0.42,
      clearcoat: 0.35,
      clearcoatRoughness: 0.4,
      transparent: ghost,
      opacity: ghost ? 0.55 : 1,
      emissive: hex,
      emissiveIntensity: 0,
    });
    return { tube, mat };
  }, [a, b, color, ghost]);
  return (
    <group>
      <mesh geometry={tube} material={mat} castShadow={!ghost}>
        {highlight && <meshPhysicalMaterial attach="material" color={WIRE_COLORS[color] ?? color} emissive="#F0B488" emissiveIntensity={0.35} roughness={0.4} />}
      </mesh>
      {[a, b].map((p, i) => (
        <group key={i} position={p}>
          <mesh geometry={housingGeo!} material={ghost ? ghostEnd : blackPlastic()} castShadow={!ghost} />
          {!ghost && <mesh geometry={pinGeo!} material={gold()} />}
        </group>
      ))}
    </group>
  );
}
