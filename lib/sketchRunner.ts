/**
 * Runs a guided project's program in real time against the breadboard: an
 * Arduino sketch on the Uno, or a MicroPython program on the Pico.
 *
 * Each animation frame advances the sketch's virtual clock by the real time
 * that passed (capped, so a hidden tab pauses rather than jumping ahead),
 * hands its pin settings to the Wire store, copies the Serial Monitor, and
 * ticks off the project's "watch" step when the circuit behaves.
 */
import { PROJECTS, buildItems, type Project, type WatchMem } from "@/data/projects";
import { Sketch } from "@/sim/arduino/interpreter";
import { PyProgram } from "@/sim/micropython/interpreter";
import { controllerFor } from "@/sim/bench";
import { SketchError } from "@/sim/arduino/errors";
import { buildProgress } from "@/sim/projectCheck";
import { circuitIO } from "@/sim/sketchIO";
import { useProjectStore } from "@/store/useProjectStore";
import { useWireStore } from "@/store/useWireStore";

/** Longest real-time step per frame. Slower frames run the sketch slower instead of skipping. */
const MAX_FRAME_MS = 250;
/** Statements per frame before yielding, so a busy loop can't freeze the page. */
const OPS_PER_FRAME = 60_000;

/** What the runner needs from either interpreter. */
type Program = Pick<Sketch, "pins" | "pinVersion" | "serial" | "serialPartial" | "serialVersion" | "notes" | "error"> & {
  step(until: number, maxOps: number): "running" | "error" | "done";
};

type Run = {
  project: Project;
  sk: Program;
  io: ReturnType<typeof circuitIO>;
  mem: WatchMem;
  simMs: number;
  last: number;
  raf: number;
  pinV: number;
  serialV: number;
  notes: number;
  built: { parts: unknown; wires: unknown; ok: boolean };
};

let run: Run | null = null;

const circuit = () => {
  const s = useWireStore.getState();
  return { parts: s.parts, wires: s.wires, powered: s.powered, pressed: s.pressed };
};

/** Is the project's whole circuit on the breadboard? Cached on the board's identity. */
function isBuilt(r: Run) {
  const { parts, wires } = useWireStore.getState();
  if (r.built.parts !== parts || r.built.wires !== wires) {
    const items = buildItems(r.project);
    r.built = { parts, wires, ok: buildProgress(items, { parts, wires }, r.project.board ?? "uno") === items.length };
  }
  return r.built.ok;
}

function halt(status: "stopped" | "error" | "idle" | "done", message: string | null = null) {
  if (run) cancelAnimationFrame(run.raf);
  run = null;
  // a finished MicroPython program leaves its pins as they were, like a real Pico back at the REPL
  if (status !== "done") useWireStore.getState().setDriven(null);
  useProjectStore.getState().setRun({ status, message, stale: false });
}

function frame(now: number) {
  const r = run;
  if (!r) return;
  const ps = useProjectStore.getState();
  const ws = useWireStore.getState();
  const board = controllerFor(r.project.board ?? "uno").name;
  const what = r.project.board === "pico" ? "program" : "sketch";
  if (!ws.powered) return halt("stopped", `The ${board} lost power, so the ${what} stopped. Press Run to start it again.`);

  r.simMs += Math.min(MAX_FRAME_MS, Math.max(0, now - r.last));
  r.last = now;
  const state = r.sk.step(r.simMs * 1000, OPS_PER_FRAME);
  const { sk } = r;

  if (sk.pinVersion !== r.pinV) {
    r.pinV = sk.pinVersion;
    ws.setDriven(sk.pins);
  }
  if (sk.serialVersion !== r.serialV || sk.notes.length !== r.notes) {
    r.serialV = sk.serialVersion;
    r.notes = sk.notes.length;
    ps.setRun({ serial: sk.serial.slice(-200), serialPartial: sk.serialPartial, notes: [...sk.notes] });
  }
  if (sk.error) {
    ps.setRun({ error: { line: sk.error.line, message: sk.error.message } });
    return halt("error");
  }
  const sim = r.io.solve(sk.pins);
  if (sim.fault) return halt("stopped", `Short circuit: the ${board}'s power cut out and the ${what} stopped. Fix the wiring, then press Run.`);
  if (sim.off) return halt("stopped", `${sim.off} The program stopped. Fix the wiring, then press Run.`);

  const watch = r.project.steps.find((s) => s.kind === "watch");
  if (watch?.kind === "watch" && !ps.progress[r.project.id]?.watched && isBuilt(r)) {
    if (watch.watch({ sim, parts: ws.parts, pressed: ws.pressed, serial: sk.serial }, r.mem)) ps.mark(r.project.id, { watched: true });
  }
  if (state === "done")
    return halt(
      "done",
      "The program reached its last line and finished. The pins keep their last settings, as on a real Pico. Wrap the code in a while True: loop to keep it running.",
    );
  r.raf = requestAnimationFrame(frame);
}

/** Upload and start a project's sketch. Returns false when it doesn't compile. */
export function runSketch(projectId: string): boolean {
  stopSketch();
  const project = PROJECTS.find((p) => p.id === projectId);
  if (!project) return false;
  const ps = useProjectStore.getState();
  const io = circuitIO(circuit, controllerFor(project.board ?? "uno"));
  let sk: Program;
  try {
    const src = ps.codeFor(projectId);
    sk = project.board === "pico" ? new PyProgram(src, io) : new Sketch(src, io);
  } catch (e) {
    const err = e instanceof SketchError ? e : new SketchError(0, (e as Error).message);
    ps.setRun({ status: "error", runId: projectId, error: { line: err.line, message: err.message }, message: null, stale: false });
    return false;
  }
  if (!useWireStore.getState().powered) useWireStore.getState().setPowered(true);
  ps.setRun({ status: "running", runId: projectId, error: null, message: null, serial: [], serialPartial: "", notes: [], stale: false });
  ps.mark(projectId, { ran: true });
  const now = performance.now();
  run = { project, sk, io, mem: {}, simMs: 0, last: now, raf: 0, pinV: -1, serialV: -1, notes: 0, built: { parts: null, wires: null, ok: false } };
  run.raf = requestAnimationFrame(frame);
  return true;
}

/** Stop the sketch. Like pressing reset and holding it: every pin goes back to an input. */
export function stopSketch() {
  if (run) halt("stopped");
  else if (useProjectStore.getState().status === "done") halt("stopped");
}

export function clearSerial() {
  if (run) {
    run.sk.serial.length = 0;
    run.sk.serialPartial = "";
  }
  useProjectStore.getState().setRun({ serial: [], serialPartial: "" });
}

export const isRunning = () => run !== null;
