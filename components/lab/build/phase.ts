import type { BoardSpec } from "@/data/types";
import type { BuildPlan } from "@/data/build";
import type { JointState } from "@/store/useBuildStore";

export type BuildPhase = "place" | "solder" | "done";

/** Through-hole pins to solder: every header pin (pads like the Pico's debug pads are left out). */
export function solderPins(board: BoardSpec) {
  return board.pins.filter((p) => !p.pad).map((p) => ({ x: p.x, y: p.y }));
}

export function goodCount(joints: Record<number, JointState>) {
  return Object.values(joints).filter((s) => s === "good").length;
}

export function buildPhase(plan: BuildPlan, placed: string[], joints: Record<number, JointState>, pins: number): BuildPhase {
  if (plan.steps.some((s) => !placed.includes(s.id))) return "place";
  if (plan.solder === "none") return "done";
  return goodCount(joints) >= pins ? "done" : "solder";
}
