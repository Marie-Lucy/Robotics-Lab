import { create } from "zustand";
import { loadJSON, saveJSON } from "@/lib/storage";
import { PROJECTS } from "@/data/projects";

type Progress = { ran?: boolean; watched?: boolean };
type Saved = { active: string | null; code: Record<string, string>; progress: Record<string, Progress>; showAll: boolean };

/** "done": a MicroPython program ran off its last line (it ended; its pins keep their settings). */
export type RunStatus = "idle" | "running" | "error" | "stopped" | "done";

type ProjectState = Saved & {
  hydrated: boolean;
  hydrate: () => void;
  setActive: (id: string | null) => void;
  /** The sketch for a project: the learner's edited copy, or the original. */
  codeFor: (id: string) => string;
  setCode: (id: string, src: string) => void;
  resetCode: (id: string) => void;
  mark: (id: string, patch: Progress) => void;
  restart: (id: string) => void;
  setShowAll: (on: boolean) => void;

  // the running sketch (not saved)
  status: RunStatus;
  /** The project whose sketch is running or last ran. */
  runId: string | null;
  /** Why it stopped, when it wasn't the Stop button. */
  message: string | null;
  error: { line: number; message: string } | null;
  serial: string[];
  serialPartial: string;
  notes: string[];
  /** The code changed since Run was pressed. */
  stale: boolean;
  setRun: (patch: Partial<Pick<ProjectState, "status" | "runId" | "message" | "error" | "serial" | "serialPartial" | "notes" | "stale">>) => void;
};

const KEY = "projects";

export const useProjectStore = create<ProjectState>((set, get) => {
  const commit = (patch: Partial<Saved>) => {
    set(patch);
    const { active, code, progress, showAll } = get();
    saveJSON(KEY, { active, code, progress, showAll });
  };
  return {
    active: null,
    code: {},
    progress: {},
    showAll: false,
    hydrated: false,
    hydrate: () => {
      if (get().hydrated) return;
      const s = loadJSON<Partial<Saved> | null>(KEY, null);
      set({
        hydrated: true,
        ...(s && typeof s === "object"
          ? {
              active: typeof s.active === "string" && PROJECTS.some((p) => p.id === s.active) ? s.active : null,
              code: s.code ?? {},
              progress: s.progress ?? {},
              showAll: !!s.showAll,
            }
          : {}),
      });
    },
    setActive: (active) => commit({ active }),
    codeFor: (id) => get().code[id] ?? PROJECTS.find((p) => p.id === id)?.sketch ?? "",
    setCode: (id, src) => {
      commit({ code: { ...get().code, [id]: src } });
      if (get().runId === id && get().status === "running") set({ stale: true });
      if (get().error) set({ error: null });
    },
    resetCode: (id) => {
      const code = { ...get().code };
      delete code[id];
      commit({ code });
      set({ error: null, stale: get().status === "running" });
    },
    mark: (id, patch) => commit({ progress: { ...get().progress, [id]: { ...get().progress[id], ...patch } } }),
    restart: (id) => {
      const progress = { ...get().progress };
      delete progress[id];
      commit({ progress });
    },
    setShowAll: (showAll) => commit({ showAll }),

    status: "idle",
    runId: null,
    message: null,
    error: null,
    serial: [],
    serialPartial: "",
    notes: [],
    stale: false,
    setRun: (patch) => set(patch),
  };
});
