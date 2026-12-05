import { create } from "zustand";
import type { BoardId, PinGroup } from "@/data/types";
import { BOARD_ORDER } from "@/data/boards";
import { loadJSON, saveJSON } from "@/lib/storage";

export type LayerKey = "silkscreen" | "labels" | Exclude<PinGroup, "other">;

export const PIN_LAYERS: { key: Exclude<PinGroup, "other">; label: string; color: string }[] = [
  { key: "power", label: "Power", color: "#EF4444" },
  { key: "ground", label: "Ground", color: "#111827" },
  { key: "gpio", label: "GPIO", color: "#F472B6" },
  { key: "analog", label: "Analog", color: "#A78BFA" },
  { key: "comm", label: "I2C · SPI · UART", color: "#60A5FA" },
];

/** When a pin is in several active layers, the more specific colour wins. */
export const LAYER_PRIORITY: Exclude<PinGroup, "other">[] = ["power", "ground", "comm", "analog", "gpio"];

export type Hovered = { kind: "pin" | "part"; id: string } | null;

type ExploreState = {
  /** The board on the stage. */
  boardId: BoardId;
  setBoard: (id: BoardId) => void;
  /** Restore the last board from localStorage (client only). */
  hydrateBoard: () => void;
  layers: Record<LayerKey, boolean>;
  toggleLayer: (k: LayerKey) => void;
  /** What the pointer is over right now. */
  hover: Hovered;
  setHover: (h: Hovered) => void;
  /** What was tapped (touch) or clicked; keeps its tooltip open. */
  selected: Hovered;
  setSelected: (h: Hovered) => void;
  /** "What is GPIO?" explainer: pulse every GPIO pin. */
  gpioExplain: boolean;
  setGpioExplain: (on: boolean) => void;
  /** Bumped to ask the scene to return to the default camera. */
  resetViewTick: number;
  resetView: () => void;
  /** True while the camera is zoomed onto a part (enables depth of field). */
  focused: boolean;
  setFocused: (f: boolean) => void;
};

export const useExploreStore = create<ExploreState>((set) => ({
  boardId: "uno",
  setBoard: (boardId) => {
    saveJSON("board", boardId);
    set((s) => ({ boardId, hover: null, selected: null, focused: false, resetViewTick: s.resetViewTick + 1 }));
  },
  hydrateBoard: () => {
    const id = loadJSON<string>("board", "uno");
    if ((BOARD_ORDER as string[]).includes(id)) set({ boardId: id as BoardId });
  },
  layers: { silkscreen: true, labels: false, power: false, ground: false, gpio: false, analog: false, comm: false },
  toggleLayer: (k) => set((s) => ({ layers: { ...s.layers, [k]: !s.layers[k] } })),
  hover: null,
  setHover: (hover) => set({ hover }),
  selected: null,
  setSelected: (selected) => set({ selected }),
  gpioExplain: false,
  setGpioExplain: (gpioExplain) => set({ gpioExplain }),
  resetViewTick: 0,
  resetView: () => set((s) => ({ resetViewTick: s.resetViewTick + 1, focused: false })),
  focused: false,
  setFocused: (focused) => set({ focused }),
}));
