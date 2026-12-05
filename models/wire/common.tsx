"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { MM, PCB_THICKNESS } from "../shared/units";

/**
 * Shared pieces for the Wire-mode models. Every breadboard part is modelled
 * with its origin at the hole of its first leg, on the breadboard's top
 * surface; +x runs along the row towards the next leg, and the parent turns
 * the part in quarter turns about +y.
 */

/** The bench is the plane the boards stand on (the Uno's PCB bottom). */
export const BENCH_Y = -PCB_THICKNESS;
/** Breadboard top surface above the Uno's PCB top, mm. */
export const BB_TOP = BENCH_Y + 8.5;

/** Tinned steel for component leads. */
let leadMat: THREE.MeshStandardMaterial | null = null;
export function leadMaterial() {
  return (leadMat ??= new THREE.MeshStandardMaterial({ color: "#c7cacf", metalness: 1, roughness: 0.28 }));
}

/** A bent wire lead through points given in mm (part-local). */
export function Lead({ points, radius = 0.26, material }: { points: [number, number, number][]; radius?: number; material?: THREE.Material }) {
  const geo = useMemo(() => {
    const path = new THREE.CurvePath<THREE.Vector3>();
    const v = points.map(([x, y, z]) => new THREE.Vector3(x * MM, y * MM, z * MM));
    for (let i = 0; i < v.length - 1; i++) path.add(new THREE.LineCurve3(v[i], v[i + 1]));
    return new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, Math.max(8, v.length * 6), radius * MM, 6, false);
  }, [points, radius]);
  return <mesh geometry={geo} material={material ?? leadMaterial()} castShadow />;
}

/** Depth the leads go into a hole (hidden below the surface). */
export const IN_HOLE = -2.5;
