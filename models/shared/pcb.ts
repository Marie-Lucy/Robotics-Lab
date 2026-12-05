import * as THREE from "three";
import { MM, PCB_THICKNESS } from "./units";

export type Hole = { x: number; y: number; d: number };

/**
 * Board outline as a 2D shape in millimetres (origin at the lower-left
 * corner, +x right, +y towards the back of the board), with mounting holes.
 */
export function roundedRectShape(w: number, h: number, r: number, holes: Hole[] = []) {
  const s = new THREE.Shape();
  s.moveTo(r, 0);
  s.lineTo(w - r, 0);
  s.quadraticCurveTo(w, 0, w, r);
  s.lineTo(w, h - r);
  s.quadraticCurveTo(w, h, w - r, h);
  s.lineTo(r, h);
  s.quadraticCurveTo(0, h, 0, h - r);
  s.lineTo(0, r);
  s.quadraticCurveTo(0, 0, r, 0);
  for (const hole of holes) {
    const p = new THREE.Path();
    p.absarc(hole.x, hole.y, hole.d / 2, 0, Math.PI * 2, true);
    s.holes.push(p);
  }
  return s;
}

/** Arbitrary polygon outline (mm, lower-left origin) with mounting holes. */
export function polygonShape(points: [number, number][], holes: Hole[] = []) {
  const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const hole of holes) {
    const p = new THREE.Path();
    p.absarc(hole.x, hole.y, hole.d / 2, 0, Math.PI * 2, true);
    s.holes.push(p);
  }
  return s;
}

/**
 * Extrude an outline into a board, lying flat on the XZ plane with its top
 * face at y = 0 in scene units. Material groups: 0 = top, 1 = edges, 2 = bottom. Board-local mm (x, y) map to scene
 * (x * MM, -, -y * MM) so +y in the drawing points away from the viewer.
 */
export function pcbGeometry(shape: THREE.Shape, thickness = PCB_THICKNESS) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
    curveSegments: 24,
  });
  // ExtrudeGeometry puts both caps in group 0 (bottom faces first, then top).
  // Split them so the bottom can have its own plain material (index 2).
  const caps = geo.groups.find((g) => g.materialIndex === 0);
  if (caps) {
    const half = caps.count / 2;
    geo.groups = geo.groups.filter((g) => g !== caps);
    geo.addGroup(caps.start, half, 2);
    geo.addGroup(caps.start + half, half, 0);
  }
  // Extrude runs along +z; lay it flat with the top face at y = 0.
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -thickness, 0);
  geo.scale(MM, MM, MM);
  return geo;
}

/** Convert drawing coordinates (mm, lower-left origin) into scene units. */
export const at = (x: number, y: number, z = 0): [number, number, number] => [x * MM, z * MM, -y * MM];
