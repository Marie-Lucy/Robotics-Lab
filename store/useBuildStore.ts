import { create } from "zustand";
import type { BoardId } from "@/data/types";
import { loadJSON, saveJSON } from "@/lib/storage";

export type JointState = "good" | "cold";

export type BoardBuild = {
  /** Build-step ids placed so far, in order. */
  placed: string[];
  /** Pin index → solder state. Missing means not soldered yet. */
  joints: Record<number, JointState>;
};

const EMPTY: BoardBuild = { placed: [], joints: {} };

type BuildState = {
  builds: Partial<Record<BoardId, BoardBuild>>;
  /** Plays the short sounds (click, sizzle, chime). Off is remembered. */
  sound: boolean;
  hydrated: boolean;
  hydrate: () => void;
  get: (id: BoardId) => BoardBuild;
  place: (id: BoardId, step: string) => void;
  setJoint: (id: BoardId, pin: number, s: JointState) => void;
  setJoints: (id: BoardId, joints: Record<number, JointState>) => void;
  reset: (id: BoardId) => void;
  toggleSound: () => void;

  /** Last part that snapped in (its "what this does" card). */
  lastPlaced: string | null;
  /** A wrong drop: which step, and a short hint. Bumps `missTick` so the tray can shake. */
  miss: { step: string; hint: string } | null;
  missTick: number;
  setMiss: (m: { step: string; hint: string } | null) => void;
  /** Bumped when a board is finished in this session, to play the celebration. */
  celebrateTick: number;
  celebrate: () => void;
};

function persist(s: { builds: BuildState["builds"]; sound: boolean }) {
  saveJSON("build", { builds: s.builds, sound: s.sound });
}

export const useBuildStore = create<BuildState>((set, get) => ({
  builds: {},
  sound: true,
  hydrated: false,
  hydrate: () => {
    if (get().hydrated) return;
    const saved = loadJSON<{ builds?: BuildState["builds"]; sound?: boolean }>("build", {});
    set({ builds: saved.builds ?? {}, sound: saved.sound ?? true, hydrated: true });
  },
  get: (id) => get().builds[id] ?? EMPTY,
  place: (id, step) => {
    const b = get().get(id);
    if (b.placed.includes(step)) return;
    const builds = { ...get().builds, [id]: { ...b, placed: [...b.placed, step] } };
    set({ builds, lastPlaced: step, miss: null });
    persist({ builds, sound: get().sound });
  },
  setJoint: (id, pin, s) => {
    const b = get().get(id);
    const builds = { ...get().builds, [id]: { ...b, joints: { ...b.joints, [pin]: s } } };
    set({ builds });
    persist({ builds, sound: get().sound });
  },
  setJoints: (id, joints) => {
    const b = get().get(id);
    const builds = { ...get().builds, [id]: { ...b, joints } };
    set({ builds });
    persist({ builds, sound: get().sound });
  },
  reset: (id) => {
    const builds = { ...get().builds, [id]: EMPTY };
    set({ builds, lastPlaced: null, miss: null });
    persist({ builds, sound: get().sound });
  },
  toggleSound: () => {
    const sound = !get().sound;
    set({ sound });
    persist({ builds: get().builds, sound });
  },
  lastPlaced: null,
  miss: null,
  missTick: 0,
  setMiss: (miss) => set((s) => ({ miss, missTick: miss ? s.missTick + 1 : s.missTick })),
  celebrateTick: 0,
  celebrate: () => set((s) => ({ celebrateTick: s.celebrateTick + 1 })),
}));
