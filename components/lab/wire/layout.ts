import * as THREE from "three";
import { BOARDS } from "@/data/boards";
import { MM, PITCH } from "@/models/shared/units";
import { UNO_HEADER_TOP } from "@/models/boards/ArduinoUno";
import { BB_SIZE, bbHole } from "@/sim/breadboard";
import { PART_DEFS, rotateLeg, type PlacedPart } from "@/sim/parts";
import { BB_TOP } from "@/models/wire/common";
import { motorLeadCurves } from "@/models/wire/DcMotor";
import type { Frame } from "../stage/stage";
import { PICO_COL, type BenchBoard } from "@/sim/bench";

/**
 * Where everything sits on the Wire bench (scene units, 1 = 10 mm).
 * The breadboard is centred at the origin; the Uno sits to its left with
 * its headers parallel to the breadboard rows.
 */
const UNO = BOARDS.uno;
const PICO = BOARDS.pico;
export const UNO_GAP = 12; // mm between the Uno and the breadboard
export const UNO_POS = new THREE.Vector3(-(BB_SIZE.w / 2 + UNO_GAP + UNO.size.w / 2) * MM, 0, 0);

export const WIRE_FRAME: Frame = {
  halfW: ((BB_SIZE.w + UNO_GAP + UNO.size.w) / 2 + 3) * MM,
  halfD: (BB_SIZE.d / 2 + 14) * MM,
  target: new THREE.Vector3(UNO_POS.x / 2, 0.1, 0.45),
};

/**
 * The Pico pushed into the breadboard (sim/bench.ts): pin 1 in hole h<PICO_COL>.
 * It stands on its header spacers (2.5 mm), so its top face is 1.0 + 2.5 mm
 * above the breadboard. The model is centred, with pin 1 at (1.37, 1.61) mm
 * from its USB-end corner (data/specs/pico.ts).
 */
export const PICO_SPACER = 2.5;
export const PICO_PCB = 1.0;
const pin1 = bbHole(`h${PICO_COL}`)!;
export const PICO_POS = new THREE.Vector3(
  (pin1.x + PICO.size.w / 2 - 1.37) * MM,
  (BB_TOP + PICO_PCB + PICO_SPACER) * MM,
  -(pin1.y + PICO.size.h / 2 - 1.61) * MM,
);

/** With the Pico there is nothing beside the breadboard: frame the breadboard alone. */
export const PICO_FRAME: Frame = {
  halfW: (BB_SIZE.w / 2 + 5) * MM,
  halfD: (BB_SIZE.d / 2 + 12) * MM,
  target: new THREE.Vector3(0, 0.1, 0.4),
};

export const frameFor = (b: BenchBoard) => (b === "pico" ? PICO_FRAME : WIRE_FRAME);

const unoPins = new Map(UNO.pins.map((p) => [p.id, p]));

/** Scene position of a hole's opening: a breadboard hole or "uno:<pin>". */
export function holePos(id: string, out = new THREE.Vector3()): THREE.Vector3 | null {
  if (id.startsWith("uno:")) {
    const p = unoPins.get(id.slice(4));
    if (!p) return null;
    return out.set(UNO_POS.x + (p.x - UNO.size.w / 2) * MM, UNO_HEADER_TOP * MM, UNO_POS.z - (p.y - UNO.size.h / 2) * MM);
  }
  const h = bbHole(id);
  return h ? out.set(h.x * MM, BB_TOP * MM, -h.y * MM) : null;
}

/** Nearest Uno header pin to a scene point (x, z), within 1.6 mm. */
export function nearestUnoPin(x: number, z: number): string | null {
  const bx = (x - UNO_POS.x) / MM + UNO.size.w / 2;
  const by = -(z - UNO_POS.z) / MM + UNO.size.h / 2;
  let best: string | null = null;
  let d = 1.6;
  for (const p of UNO.pins) {
    if (p.id === "NC") continue;
    const e = Math.hypot(p.x - bx, p.y - by);
    if (e < d) {
      d = e;
      best = p.id;
    }
  }
  return best;
}

/** Pose for a part model: leg 0's hole and the quarter-turn about +y. */
export function partPose(p: Pick<PlacedPart, "c" | "r" | "rot">) {
  const x = (p.c - 15.5) * PITCH;
  const y = p.r * PITCH + 1.27;
  return { position: new THREE.Vector3(x * MM, BB_TOP * MM, -y * MM), rotationY: (p.rot * Math.PI) / 2 };
}

/** mm from leg 0 to the breadboard's edge, along the part's local +z (where motors and servos sit). */
export function reachFor(p: Pick<PlacedPart, "c" | "r" | "rot">) {
  const x = (p.c - 15.5) * PITCH;
  const y = p.r * PITCH + 1.27;
  // local +z is board −y, turned by rot quarter turns
  const [dx, dy] = rotateLeg(0, -1, p.rot);
  const hw = BB_SIZE.w / 2;
  const hd = BB_SIZE.d / 2;
  const t = dx > 0 ? hw - x : dx < 0 ? x + hw : dy > 0 ? hd - y : y + hd;
  return Math.max(4, t + 2);
}

/** How high current flows over each part (mm above the board), for the flow dots. */
const FLOW_H: Record<string, number> = { led: 5, resistor: 2.2, diode: 2, ldr: 5.5, pot: 3, button: 4, transistor: 4, motor: 0, servo: 0, hcsr04: 0 };

/**
 * Paths the current takes through a part, in scene space, keyed like the
 * simulator's flow map: leg 1 → leg 2 (positive current runs along the path).
 */
export function partFlowPaths(p: PlacedPart): { key: string; points: THREE.Vector3[] }[] {
  const pose = partPose(p);
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), pose.rotationY);
  const L = (x: number, y: number, z: number) => new THREE.Vector3(x * MM, y * MM, z * MM).applyQuaternion(q).add(pose.position);
  const legs = PART_DEFS[p.type].legs.map((l) => [l.dc * PITCH, -l.dr * PITCH] as const);
  const h = FLOW_H[p.type] ?? 3;
  const over = (a: number, b: number) => [L(legs[a][0], 0, legs[a][1]), L(legs[a][0], h, legs[a][1]), L(legs[b][0], h, legs[b][1]), L(legs[b][0], 0, legs[b][1])];
  switch (p.type) {
    case "led":
    case "resistor":
    case "diode":
    case "ldr":
      return [{ key: p.id, points: over(0, 1) }];
    case "button":
      return [{ key: p.id, points: over(0, 1) }];
    case "pot":
      return [
        { key: `${p.id}:1`, points: over(0, 1) },
        { key: `${p.id}:2`, points: over(1, 2) },
      ];
    case "transistor":
      // collector → emitter
      return [{ key: p.id, points: over(2, 0) }];
    case "motor": {
      const [c0, c1] = motorLeadCurves(reachFor(p));
      const to = (v: THREE.Vector3) => v.clone().applyQuaternion(q).add(pose.position);
      const a = c0.getPoints(24).reverse().map(to);
      const b = c1.getPoints(24).map(to);
      return [{ key: p.id, points: [...a, ...b] }];
    }
    default:
      return [];
  }
}
