"use client";

import { useThree } from "@react-three/fiber";
import type { CameraControls } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { BoardSpec } from "@/data/types";
import { BOARDS } from "@/data/boards";
import { MM, PCB_THICKNESS } from "@/models/shared/units";
import { useUiStore } from "@/store/useUiStore";

/* Shared pieces of the lab stage (Explore and Build). */

export const HOME_DIR = new THREE.Vector3(0, 0.78, 0.62).normalize();

export type Frame = { halfW: number; halfD: number; target: THREE.Vector3; dir?: THREE.Vector3 };

/**
 * What must stay in frame: board + connector overhang + label strips, scene
 * units. `margin` (mm) is the room around the board; `dir` the view direction.
 */
export function frameFor(board: BoardSpec, lift: number, margin = { w: 9, d: 13 }, dir?: THREE.Vector3): Frame {
  return {
    halfW: (board.size.w / 2 + margin.w) * MM,
    halfD: (board.size.h / 2 + margin.d) * MM,
    target: new THREE.Vector3(0, 0.15 + lift * MM, dir ? 0 : 0.25),
    dir,
  };
}

/** Camera distance that fits the board for the current aspect ratio. */
function homeDistance(f: Frame, fovDeg: number, aspect: number) {
  const v = THREE.MathUtils.degToRad(fovDeg) / 2;
  const h = Math.atan(Math.tan(v) * aspect);
  const byW = f.halfW / Math.tan(h);
  // depth is foreshortened by the viewing angle
  const byD = (f.halfD * (f.dir ?? HOME_DIR).y + 0.9) / Math.tan(v);
  return Math.max(byW, byD) + 1.2;
}
export function homePos(f: Frame, fov: number, aspect: number) {
  return (f.dir ?? HOME_DIR).clone().multiplyScalar(homeDistance(f, fov, aspect)).add(f.target);
}
export const UNO_FRAME = frameFor(BOARDS.uno, 0);

/** Soft radial "bench mat" under the board, drawn in code. */
export function Bench() {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const g = c.getContext("2d")!;
    const grd = g.createRadialGradient(256, 256, 30, 256, 256, 256);
    grd.addColorStop(0, "rgba(233,239,244,1)");
    grd.addColorStop(0.55, "rgba(214,224,232,0.85)");
    grd.addColorStop(1, "rgba(214,224,232,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 512, 512);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={-PCB_THICKNESS * MM - 0.002} receiveShadow>
      <circleGeometry args={[11, 64]} />
      <meshStandardMaterial map={tex} transparent roughness={0.95} depthWrite={false} />
    </mesh>
  );
}

/** The factory Blink sketch: the L LED toggles once a second. */
export function useBlink(on: boolean) {
  const [lit, setLit] = useState(false);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => setLit((v) => !v), 1000);
    return () => clearInterval(id);
  }, [on]);
  return on && lit;
}

export function Rig({ controls, frame, tick }: { controls: React.RefObject<CameraControls | null>; frame: Frame; tick: number }) {
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const fov = useThree((s) => (s.camera as THREE.PerspectiveCamera).fov);
  const first = useRef(true);
  const lastSize = useRef({ aspect, fov });
  useEffect(() => {
    // glide on reset, board or phase changes; jump on the first frame and on resize
    const resized = lastSize.current.aspect !== aspect || lastSize.current.fov !== fov;
    const animate = !first.current && !resized;
    first.current = false;
    lastSize.current = { aspect, fov };
    const p = homePos(frame, fov, aspect);
    const t = frame.target;
    controls.current?.setLookAt(p.x, p.y, p.z, t.x, t.y, t.z, animate);
  }, [tick, controls, aspect, fov, frame]);
  // Pause the landing-style decorative animations while the camera moves.
  const setBusy = useUiStore((s) => s.setSceneBusy);
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const on = () => setBusy(true);
    const off = () => setBusy(false);
    c.addEventListener("controlstart", on);
    c.addEventListener("rest", off);
    return () => {
      c.removeEventListener("controlstart", on);
      c.removeEventListener("rest", off);
      setBusy(false);
    };
  }, [controls, setBusy]);
  return null;
}

