"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { MM } from "@/models/shared/units";

/**
 * Animated current: small glowing dots that travel along wires and through
 * parts in the conventional direction (+ to −). Speed grows with the current
 * on a log scale, so 1 mA creeps and 150 mA races. With reduced motion the
 * dots stay still and only show the direction by their spacing.
 */
export type FlowPath = { points: THREE.Vector3[]; current: number };

const MAX = 900;
const SPACING = 5.5 * MM;
const MIN_I = 0.0002;
/** Jumper insulation is 0.75 mm thick, so the beads ride on top of it, not hidden inside. */
const LIFT = 0.62 * MM;

class Track {
  curve: THREE.CurvePath<THREE.Vector3>;
  length: number;
  n: number;
  speed: number;
  offset = Math.random();
  constructor(p: FlowPath) {
    this.curve = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 0; i < p.points.length - 1; i++) {
      if (p.points[i].distanceToSquared(p.points[i + 1]) > 1e-10) this.curve.add(new THREE.LineCurve3(p.points[i], p.points[i + 1]));
    }
    this.length = this.curve.curves.length ? this.curve.getLength() : 0;
    this.n = Math.max(1, Math.floor(this.length / SPACING));
    const mmPerS = 8 + 28 * Math.log10(1 + Math.abs(p.current) * 1000);
    this.speed = (Math.sign(p.current) * mmPerS * MM) / Math.max(this.length, 1e-6);
  }
}

class FlowField {
  tracks: Track[] = [];
  tmp = new THREE.Matrix4();
  pos = new THREE.Vector3();
  set(paths: FlowPath[]) {
    const old = this.tracks;
    this.tracks = paths.filter((p) => Math.abs(p.current) > MIN_I && p.points.length > 1).map((p, i) => {
      const t = new Track(p);
      if (old[i]) t.offset = old[i].offset; // keep the dots moving smoothly between updates
      return t;
    });
  }
  step(dt: number, mesh: THREE.InstancedMesh, still: boolean) {
    let k = 0;
    for (const t of this.tracks) {
      if (!t.length) continue;
      if (!still) t.offset = (((t.offset + dt * t.speed) % 1) + 1) % 1;
      for (let i = 0; i < t.n && k < MAX; i++) {
        const u = (i / t.n + t.offset) % 1;
        t.curve.getPointAt(u, this.pos);
        this.tmp.makeTranslation(this.pos.x, this.pos.y + LIFT, this.pos.z);
        mesh.setMatrixAt(k++, this.tmp);
      }
    }
    mesh.count = k;
    mesh.instanceMatrix.needsUpdate = true;
  }
}

export function FlowDots({ paths, reduced }: { paths: FlowPath[]; reduced: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const field = useMemo(() => new FlowField(), []);
  const geo = useMemo(() => new THREE.SphereGeometry(0.5 * MM, 8, 6), []);
  // bright enough (>1.1 after tone mapping input) to catch a little bloom
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 2.1, 0.95), toneMapped: false }), []);
  useLayoutEffect(() => {
    field.set(paths);
  }, [paths, field]);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  useFrame((_, dt) => {
    if (ref.current) field.step(Math.min(dt, 1 / 30), ref.current, reduced);
  });
  return <instancedMesh ref={ref} args={[geo, mat, MAX]} frustumCulled={false} raycast={() => null} />;
}
