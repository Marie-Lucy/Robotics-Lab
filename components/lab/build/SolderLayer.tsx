"use client";

import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { MM, PCB_THICKNESS } from "@/models/shared/units";
import { tin } from "@/models/shared/materials";
import { sfxJoint, sfxSizzle } from "@/lib/sfx";
import type { JointState } from "@/store/useBuildStore";
import { bridge } from "./bridge";

const noRay = () => null;

/** Hold this long on a pad for a good joint. */
export const HOLD_S = 0.8;
/** Letting go after this much heat leaves a dull cold joint. Less is ignored. */
const COLD_AFTER = 0.18;

/**
 * Live soldering state shared with the iron and the smoke (world space).
 * Mutable, read in useFrame, so nothing re-renders while you solder.
 */
export const solderLive = {
  /** World position of the hovered joint's tip, or null. */
  hover: null as THREE.Vector3 | null,
  /** Joint being heated: world tip position and 0–1 progress. */
  heat: null as null | { pos: THREE.Vector3; progress: number },
  /** World y of the solder surface (for the iron to follow the pointer). */
  surfaceY: 0,
  /** Bumped when a joint finishes, for the smoke puff. */
  puffs: [] as THREE.Vector3[],
};

type Props = {
  pins: { x: number; y: number }[];
  side: "top" | "bottom";
  thickness?: number;
  joints: Record<number, JointState>;
  onJoint: (i: number, s: JointState) => void;
  /** Camera orbit on/off: off while the pointer is on a pad so pressing solders. */
  setOrbit: (on: boolean) => void;
  sound: boolean;
};

/**
 * Through-hole joints for the solder mini game, in board-local space.
 * Each pin shows its pad and the pin stub. Press and hold on it: the solder
 * flows into a shiny cone over HOLD_S seconds. Let go early and you get a
 * dull, lumpy cold joint, which you can heat again to fix.
 */
export function SolderLayer({ pins, side, thickness = PCB_THICKNESS, joints, onJoint, setOrbit, sound }: Props) {
  const n = pins.length;
  const dir = side === "bottom" ? -1 : 1;
  const base = side === "bottom" ? -thickness : 0;
  const stub = side === "bottom" ? 1.8 : 1.4;

  const padRef = useRef<THREE.InstancedMesh>(null);
  const stubRef = useRef<THREE.InstancedMesh>(null);
  const goodRef = useRef<THREE.InstancedMesh>(null);
  const coldRef = useRef<THREE.InstancedMesh>(null);
  const hitRef = useRef<THREE.InstancedMesh>(null);
  const ringRef = useRef<THREE.InstancedMesh>(null);
  const groupRef = useRef<THREE.Group>(null);

  const geos = useMemo(() => {
    // concave fillet: wide at the pad, hugging the pin near the top
    const prof: THREE.Vector2[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      prof.push(new THREE.Vector2((0.36 + 0.56 * (1 - t) * (1 - t)) * MM, t * 0.95 * MM));
    }
    prof.push(new THREE.Vector2(0.001, 0.98 * MM));
    const cone = new THREE.LatheGeometry(prof, 20);
    const cold = new THREE.IcosahedronGeometry(0.78 * MM, 1);
    // squash and roughen the blob
    const p = cold.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const k = 0.85 + 0.3 * Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1);
      p.setXYZ(i, p.getX(i) * k, Math.max(0, p.getY(i)) * 0.9 * k, p.getZ(i) * k);
    }
    cold.computeVertexNormals();
    return {
      pad: new THREE.RingGeometry(0.5 * MM, 1.0 * MM, 24).rotateX(Math.PI / 2),
      stub: new THREE.BoxGeometry(0.64 * MM, stub * MM, 0.64 * MM).translate(0, (stub / 2) * MM, 0),
      cone,
      cold,
      hit: new THREE.CylinderGeometry(1.3 * MM, 1.3 * MM, 3 * MM, 10).translate(0, 1.2 * MM, 0),
      ring: new THREE.RingGeometry(1.08 * MM, 1.38 * MM, 32).rotateX(-Math.PI / 2),
    };
  }, [stub]);
  useEffect(() => () => Object.values(geos).forEach((g) => g.dispose()), [geos]);

  const mats = useMemo(
    () => ({
      pad: new THREE.MeshStandardMaterial({ color: "#c9cbcf", metalness: 1, roughness: 0.35, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      cold: new THREE.MeshStandardMaterial({ color: "#8d9096", metalness: 0.6, roughness: 0.85, flatShading: true }),
      hit: new THREE.MeshBasicMaterial({ visible: false }),
      stub: new THREE.MeshStandardMaterial({ color: "#d9b36a", metalness: 1, roughness: 0.3 }),
      // "to do" target rings around pads that still need solder
      ring: new THREE.MeshBasicMaterial({ color: "#F0B488", transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    }),
    [],
  );

  // flip everything for the underside: local "up" for a joint is `dir`
  const flip = useMemo(() => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), side === "bottom" ? Math.PI : 0), [side]);

  // static: pads, stubs, hit boxes
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const one = new THREE.Vector3(1, 1, 1);
    pins.forEach((p, i) => {
      const pos = new THREE.Vector3(p.x * MM, (base + dir * 0.03) * MM, -p.y * MM);
      m.compose(pos, flip, one);
      padRef.current?.setMatrixAt(i, m);
      stubRef.current?.setMatrixAt(i, m);
      hitRef.current?.setMatrixAt(i, m);
    });
    for (const r of [padRef, stubRef, hitRef]) {
      if (!r.current) continue;
      r.current.instanceMatrix.needsUpdate = true;
      r.current.computeBoundingSphere();
      r.current.computeBoundingBox();
    }
  }, [pins, base, dir, flip]);

  // live interaction state
  const st = useRef({ heating: -1, t0: 0, down: false, hover: -1, stop: () => {} });
  const jointsRef = useRef(joints);
  useLayoutEffect(() => {
    jointsRef.current = joints;
  }, [joints]);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), v: new THREE.Vector3(), s: new THREE.Vector3(), w: new THREE.Vector3() }), []);

  const tipWorld = (i: number, out: THREE.Vector3) => {
    const p = pins[i];
    out.set(p.x * MM, (base + dir * (stub + 0.1)) * MM, -p.y * MM);
    return groupRef.current ? groupRef.current.localToWorld(out) : out;
  };

  const writeCones = (heatProgress: number) => {
    const g = goodRef.current;
    const c = coldRef.current;
    const r = ringRef.current;
    if (!g || !c) return;
    const js = jointsRef.current;
    pins.forEach((p, i) => {
      const s = js[i];
      let good = s === "good" ? 1 : 0;
      let cold = s === "cold" ? 1 : 0;
      if (i === st.current.heating && s !== "good") {
        good = 1 - Math.pow(1 - heatProgress, 2.4);
        cold = cold * (1 - heatProgress);
      }
      tmp.v.set(p.x * MM, base * MM, -p.y * MM);
      tmp.m.compose(tmp.v, flip, tmp.s.setScalar(good));
      g.setMatrixAt(i, tmp.m);
      tmp.m.compose(tmp.v, flip, tmp.s.setScalar(cold));
      c.setMatrixAt(i, tmp.m);
      const todo = s !== "good" && i !== st.current.heating;
      const ringScale = todo ? (i === st.current.hover ? 1.35 : 1) : 0;
      tmp.v.y = (base + dir * 0.06) * MM;
      tmp.m.compose(tmp.v, flip, tmp.s.setScalar(ringScale));
      r?.setMatrixAt(i, tmp.m);
    });
    g.instanceMatrix.needsUpdate = true;
    c.instanceMatrix.needsUpdate = true;
    if (r) r.instanceMatrix.needsUpdate = true;
  };

  useLayoutEffect(() => {
    writeCones(0);
    goodRef.current?.computeBoundingSphere();
    ringRef.current?.computeBoundingSphere();
    coldRef.current?.computeBoundingSphere();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joints, pins]);

  const start = (i: number) => {
    if (jointsRef.current[i] === "good") return;
    st.current.heating = i;
    st.current.t0 = performance.now();
    st.current.stop();
    st.current.stop = sound ? sfxSizzle() : () => {};
  };
  const finish = (releasedEarly: boolean) => {
    let early = releasedEarly;
    const s = st.current;
    const i = s.heating;
    if (i < 0) return;
    const progress = (performance.now() - s.t0) / 1000 / HOLD_S;
    // on a slow frame the release can arrive before the frame that completes the joint
    if (progress >= 1) early = false;
    s.heating = -1;
    s.stop();
    s.stop = () => {};
    solderLive.heat = null;
    if (!early) {
      onJoint(i, "good");
      if (sound) sfxJoint();
      solderLive.puffs.push(tipWorld(i, new THREE.Vector3()));
    } else if (progress >= COLD_AFTER / HOLD_S && jointsRef.current[i] !== "good") {
      onJoint(i, "cold");
    } else {
      writeCones(0);
    }
  };

  useEffect(() => {
    const s = st.current;
    const up = () => {
      st.current.down = false;
      finish(true);
      if (st.current.hover < 0) setOrbit(true);
    };
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      s.stop();
      solderLive.heat = null;
      solderLive.hover = null;
      setOrbit(true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lastHover = useRef(-2);
  useFrame(({ clock }) => {
    const s = st.current;
    const ring = ringRef.current;
    if (ring) (ring.material as THREE.MeshBasicMaterial).opacity = 0.45 + 0.35 * Math.sin(clock.elapsedTime * 4);
    if (s.hover !== lastHover.current && s.heating < 0) {
      lastHover.current = s.hover;
      writeCones(0);
    }
    // surface height for the iron, from the first pin's tip
    if (n) solderLive.surfaceY = tipWorld(0, tmp.w).y;
    solderLive.hover = s.hover >= 0 ? tipWorld(s.hover, solderLive.hover ?? new THREE.Vector3()) : null;
    if (s.heating < 0) return;
    const progress = Math.min(1, (performance.now() - s.t0) / 1000 / HOLD_S);
    solderLive.heat = { pos: tipWorld(s.heating, solderLive.heat?.pos ?? new THREE.Vector3()), progress };
    writeCones(progress);
    if (progress >= 1) finish(false);
  });

  const { camera, gl } = useThree();
  useEffect(() => {
    bridge.projectJoint = (i) => {
      if (i >= n) return null;
      const v = tipWorld(i, new THREE.Vector3()).project(camera);
      const r = gl.domElement.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    };
    return () => {
      bridge.projectJoint = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, gl, n]);

  const id = (e: ThreeEvent<PointerEvent>) => (e.instanceId ?? -1);

  return (
    <group ref={groupRef}>
      {side === "bottom" && <instancedMesh ref={padRef} args={[geos.pad, mats.pad, n]} raycast={noRay} receiveShadow />}
      <instancedMesh ref={stubRef} args={[geos.stub, mats.stub, n]} raycast={noRay} castShadow />
      <instancedMesh ref={goodRef} args={[geos.cone, tin(), n]} raycast={noRay} castShadow frustumCulled={false} />
      <instancedMesh ref={coldRef} args={[geos.cold, mats.cold, n]} raycast={noRay} frustumCulled={false} />
      <instancedMesh ref={ringRef} args={[geos.ring, mats.ring, n]} raycast={noRay} frustumCulled={false} renderOrder={11} />
      <instancedMesh
        ref={hitRef}
        args={[geos.hit, mats.hit, n]}
        onPointerOver={(e) => {
          e.stopPropagation();
          const i = id(e);
          st.current.hover = i;
          setOrbit(false);
          if (st.current.down && i !== st.current.heating) {
            finish(true);
            start(i);
          }
          document.body.style.cursor = "crosshair";
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          const i = id(e);
          if (st.current.hover === i) st.current.hover = -1;
          if (st.current.heating === i) finish(true);
          if (!st.current.down) setOrbit(true);
          document.body.style.cursor = "";
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          const i = id(e);
          st.current.down = true;
          st.current.hover = i;
          setOrbit(false);
          start(i);
        }}
      />
    </group>
  );
}
