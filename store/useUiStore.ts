import { create } from "zustand";

export type LabMode = "explore" | "build" | "wire" | "projects";

export const LAB_MODES: { id: LabMode; label: string }[] = [
  { id: "explore", label: "Explore" },
  { id: "build", label: "Build" },
  { id: "wire", label: "Wire" },
  { id: "projects", label: "Projects" },
];

type UiState = {
  mode: LabMode;
  setMode: (mode: LabMode) => void;
  /**
   * True while the 3D canvas is doing heavy work (camera moves, soldering,
   * simulation). Decorative background animation pauses so the scene keeps 60fps.
   */
  sceneBusy: boolean;
  setSceneBusy: (busy: boolean) => void;
  /** The recording studio is open (full screen, over the lab). */
  studio: boolean;
  setStudio: (on: boolean) => void;
};

export const useUiStore = create<UiState>((set) => ({
  mode: "explore",
  setMode: (mode) => set({ mode }),
  sceneBusy: false,
  setSceneBusy: (sceneBusy) => set({ sceneBusy }),
  studio: false,
  setStudio: (studio) => set({ studio }),
}));
