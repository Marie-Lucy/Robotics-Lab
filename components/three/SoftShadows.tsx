"use client";

import { AccumulativeShadows, RandomizedLight } from "@react-three/drei";
import { memo } from "react";
import { MM, PCB_THICKNESS } from "@/models/shared/units";

type Props = {
  /** Accumulation passes. One pass runs per frame, so this is also the fade-in length in frames. */
  frames: number;
  opacity: number;
  /** Size of the shadow plane, scene units. */
  scale: number;
  /** Centre of the shadow plane on x, scene units. */
  x?: number;
  /** Position of the light cluster. */
  lx: number;
  ly: number;
  lz: number;
};

/**
 * Soft shadows baked under the bench, shared by the lab scenes.
 *
 * Two things keep the bake off the main thread's critical path:
 * - memo: drei's AccumulativeShadows re-bakes on every render of itself, so a parent
 *   re-render (hover, simulation tick, store update) would redo the whole bake. Here it
 *   only re-renders when these props change; pass a `key` to force a fresh bake.
 * - temporal: one pass per frame instead of all passes in one long task, so loading a
 *   scene never blocks input for hundreds of milliseconds. The shadow fades in instead.
 */
export const SoftShadows = memo(function SoftShadows({ frames, opacity, scale, x = 0, lx, ly, lz }: Props) {
  return (
    <AccumulativeShadows
      temporal
      frames={frames}
      alphaTest={0.75}
      opacity={opacity}
      scale={scale}
      position={[x, -PCB_THICKNESS * MM - 0.001, 0]}
      color="#1d3550"
    >
      <RandomizedLight amount={6} radius={4} ambient={0.45} intensity={1} position={[lx, ly, lz]} bias={0.0005} />
    </AccumulativeShadows>
  );
});
