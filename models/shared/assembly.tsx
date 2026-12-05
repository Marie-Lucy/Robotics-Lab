"use client";

import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { MM } from "./units";

/**
 * Build-mode hooks for board models. When a scene provides an AssemblyContext,
 * every <Part> registers its group here and reads a mutable "live" state each
 * frame (no React re-renders while dragging):
 *  - hidden parts are not drawn until they are placed
 *  - the dragged part follows the pointer, floating above the board
 *  - a freshly placed part drops onto its footprint with a small bounce
 * Without the context (landing, Explore) parts are plain groups.
 */
export type AssemblyLive = {
  hidden: Set<string>;
  /** Part ids being dragged and their offset from the footprint, scene units (null = off the board). */
  drag: { ids: Set<string>; offset: THREE.Vector3 | null } | null;
  /** Part id → drop start time (performance.now()). */
  drops: Map<string, number>;
};

export type Assembly = {
  live: React.RefObject<AssemblyLive>;
  register: (id: string, g: THREE.Group) => void;
  unregister: (id: string, g: THREE.Group) => void;
  /** When true, models leave out their factory solder joints (build mode solders them). */
  unsoldered: boolean;
};

const Ctx = createContext<Assembly | null>(null);
export const AssemblyProvider = Ctx.Provider;
export const useAssembly = () => useContext(Ctx);

const DROP_MS = 520;
const DROP_FROM = 14; // mm

/** Bouncy fall: drops from DROP_FROM mm, hits, bounces twice and settles. */
function dropHeight(t: number) {
  if (t >= 1) return 0;
  // ease-in fall for the first 40%, then two damped bounces
  if (t < 0.4) {
    const k = t / 0.4;
    return DROP_FROM * (1 - k * k);
  }
  const k = (t - 0.4) / 0.6;
  return Math.abs(Math.sin(k * Math.PI * 2)) * 2.2 * (1 - k) * (1 - k);
}

export function AssemblyGroup({ id, children }: { id: string; children: ReactNode }) {
  const a = useContext(Ctx)!;
  const ref = useRef<THREE.Group>(null);
  useEffect(() => {
    const g = ref.current!;
    a.register(id, g);
    return () => a.unregister(id, g);
  }, [a, id]);

  useFrame(() => {
    const g = ref.current;
    const live = a.live.current;
    if (!g || !live) return;
    const d = live.drag;
    if (d && d.ids.has(id)) {
      g.visible = d.offset !== null;
      if (d.offset) g.position.copy(d.offset);
      return;
    }
    g.visible = !live.hidden.has(id);
    const t0 = live.drops.get(id);
    if (t0 !== undefined) {
      const t = (performance.now() - t0) / DROP_MS;
      g.position.set(0, dropHeight(t) * MM, 0);
      if (t >= 1) live.drops.delete(id);
    } else if (g.position.lengthSq() !== 0) {
      g.position.set(0, 0, 0);
    }
  });

  return <group ref={ref}>{children}</group>;
}
