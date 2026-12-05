"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { pcbGeometry } from "./pcb";
import type { BoardTextures } from "./artwork";

/**
 * The bare circuit board: an extruded outline with code-drawn artwork on top
 * and a darker mask colour on the edges. Children are not wrapped, so callers
 * place parts in the same board-local space.
 */
export function BoardPcb({
  shape,
  textures,
  silkscreen,
  mask,
  thickness,
}: {
  shape: THREE.Shape;
  textures: { on: BoardTextures; off: BoardTextures };
  silkscreen: boolean;
  mask: string;
  thickness?: number;
}) {
  const geo = useMemo(() => pcbGeometry(shape, thickness), [shape, thickness]);
  useEffect(() => () => geo.dispose(), [geo]);

  const mats = useMemo(() => {
    const t = textures[silkscreen ? "on" : "off"];
    const top = new THREE.MeshPhysicalMaterial({
      map: t.color,
      roughness: 1,
      roughnessMap: t.roughness,
      metalness: 1,
      metalnessMap: t.metalness,
      clearcoat: 0.85,
      clearcoatMap: t.clearcoat,
      clearcoatRoughness: 0.18,
    });
    const edge = new THREE.MeshStandardMaterial({ color: new THREE.Color(mask).multiplyScalar(0.55), roughness: 0.6 });
    // The underside: plain glossy mask (seen when the board is flipped to solder).
    const bottom = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(mask).multiplyScalar(0.8),
      roughness: 0.5,
      clearcoat: 0.85,
      clearcoatRoughness: 0.2,
    });
    return [top, edge, bottom];
  }, [textures, silkscreen, mask]);
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);

  return <mesh geometry={geo} material={mats} castShadow receiveShadow />;
}
