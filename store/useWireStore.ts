import { create } from "zustand";
import { loadJSON, saveJSON } from "@/lib/storage";
import { PART_DEFS, legHoles, type PartProps, type PartType, type PlacedPart } from "@/sim/parts";
import type { Wire } from "@/sim/simulate";
import type { PinCtl } from "@/sim/uno";
import { WIRE_EXAMPLES } from "@/data/wireExamples";
import type { BuildItem } from "@/sim/projectCheck";
import { PICO_COL as PICO_FIRST, blockedHoles, type BenchBoard } from "@/sim/bench";

export type Tool =
  | { kind: "select" }
  | { kind: "place"; type: PartType; props: PartProps; rot: 0 | 1 | 2 | 3 }
  | { kind: "wire"; color: string; start: string | null };

export type Selection = { kind: "part" | "wire"; id: string } | null;

type Saved = { parts: PlacedPart[]; wires: Wire[]; pins: Record<string, PinCtl>; powered: boolean; flow: boolean };

/** One undo step: the breadboard as it was (parts, wires and hand-set pins). */
type Snap = Pick<Saved, "parts" | "wires" | "pins">;
const HISTORY = 100;

type WireState = Saved & {
  hydrated: boolean;
  hydrate: () => void;
  /** Which saved breadboard is open: "wire" for free wiring, "wire:project:<id>" for a guided project. */
  board: string;
  /** The board running the code: the Uno beside the breadboard, or a Pico pushed into it. */
  boardId: BenchBoard;
  openBoard: (key: string, boardId?: BenchBoard) => void;
  /** The board picked for free wiring (saved), and whether it has been read back yet. */
  freeBoard: BenchBoard;
  freeBoardLoaded: boolean;
  loadFreeBoard: () => void;
  setFreeBoard: (b: BenchBoard) => void;
  /** Pin settings from a running sketch. While set, they replace the hand-set pins. */
  driven: Record<string, PinCtl> | null;
  setDriven: (pins: Record<string, PinCtl> | null) => void;
  /** Plug in parts and wires at their exact holes (a guided project's "Place it for me"). */
  addItems: (items: BuildItem[], replace?: boolean) => number;
  tool: Tool;
  setTool: (t: Tool) => void;
  rotateTool: () => void;
  selected: Selection;
  select: (s: Selection) => void;
  /** Hole under the pointer ("a12", "T+3", "uno:D13"). */
  hover: string | null;
  setHover: (h: string | null) => void;
  pressed: string[];
  press: (id: string, down: boolean) => void;

  placeAt: (c: number, r: number) => boolean;
  connect: (hole: string) => void;
  removeSelected: () => void;
  pickUp: (id: string) => void;
  rotatePart: (id: string) => boolean;
  setProps: (id: string, props: PartProps) => void;
  setPin: (pin: string, ctl: PinCtl) => void;
  setPowered: (on: boolean) => void;
  setFlow: (on: boolean) => void;
  clear: () => void;
  loadExample: (id: string) => void;
  /** Undo history for the open breadboard (kept in memory, not saved). */
  past: Snap[];
  future: Snap[];
  undo: () => void;
  redo: () => void;
  /** Bumped when something new snaps in (for the click sound). */
  placedTick: number;
  /** A short hint after something didn't work (a part that doesn't fit, a used hole). */
  notice: string | null;
  noticeTick: number;
  setNotice: (n: string | null) => void;
};

const NO_HOLES: ReadonlySet<string> = new Set();
let uid = 0;
const newId = (p: string) => `${p}${Date.now().toString(36)}${(uid++).toString(36)}`;

/** Every hole that already holds a leg, a wire end, or a pin of the board (`blocked`). */
export function usedHoles(parts: PlacedPart[], wires: Wire[], skipPart?: string, blocked: ReadonlySet<string> = NO_HOLES) {
  const used = new Set<string>(blocked);
  for (const p of parts) if (p.id !== skipPart) for (const h of legHoles(p)) if (h) used.add(h);
  for (const w of wires) {
    used.add(w.a);
    used.add(w.b);
  }
  return used;
}

/** Can this part go here? Every leg needs a free hole. */
export function canPlace(
  p: Pick<PlacedPart, "type" | "c" | "r" | "rot">,
  parts: PlacedPart[],
  wires: Wire[],
  skipPart?: string,
  blocked: ReadonlySet<string> = NO_HOLES,
) {
  const holes = legHoles(p);
  if (holes.some((h) => !h)) return false;
  const used = usedHoles(parts, wires, skipPart, blocked);
  return holes.every((h) => !used.has(h!));
}

function save(s: Saved & { board: string }) {
  saveJSON(s.board, { parts: s.parts, wires: s.wires, pins: s.pins, powered: s.powered, flow: s.flow });
}

const FREE_BOARD_KEY = "wire:bench";
const FIRST = WIRE_EXAMPLES.find((e) => !e.board)!;
const FIRST_PICO = WIRE_EXAMPLES.find((e) => e.board === "pico")!;

const snap = (s: Snap): Snap => ({ parts: s.parts, wires: s.wires, pins: s.pins });
const RESET_TOOLS = { selected: null, pressed: [] as string[], tool: { kind: "select" } as Tool };

/**
 * Edits with the same key close together become one undo step (dragging a
 * knob, typing a value). "move" joins picking a part up with putting it down.
 */
let lastKey: string | null = null;
let lastAt = 0;

export const useWireStore = create<WireState>((set, get) => {
  const commit = (patch: Partial<Saved>, key?: string) => {
    if ("parts" in patch || "wires" in patch || "pins" in patch) {
      const s = get();
      const now = Date.now();
      const merge = !!key && key === lastKey && (key === "move" || now - lastAt < 800);
      set(merge ? { future: [] } : { past: [...s.past, snap(s)].slice(-HISTORY), future: [] });
      lastKey = key ?? null;
      lastAt = now;
    }
    set(patch);
    save(get());
  };
  const restore = (to: Snap, past: Snap[], future: Snap[]) => {
    lastKey = null;
    set({ ...to, past, future, ...RESET_TOOLS });
    save(get());
  };
  return {
    parts: FIRST.parts,
    wires: FIRST.wires,
    pins: FIRST.pins,
    powered: true,
    flow: true,
    hydrated: false,
    hydrate: () => {
      if (!get().hydrated) get().openBoard("wire");
    },
    board: "wire",
    boardId: "uno",
    openBoard: (key, boardId = "uno") => {
      if (get().hydrated && get().board === key && get().boardId === boardId) return;
      const s = loadJSON<Partial<Saved> | null>(key, null);
      const first = key === "wire" ? FIRST : key === "wire:pico" ? FIRST_PICO : null;
      const blank = first ? { parts: first.parts, wires: first.wires, pins: first.pins } : { parts: [], wires: [], pins: {} };
      lastKey = null;
      set({
        hydrated: true,
        board: key,
        boardId,
        past: [],
        future: [],
        selected: null,
        pressed: [],
        hover: null,
        driven: null,
        tool: { kind: "select" },
        ...(s && Array.isArray(s.parts) && Array.isArray(s.wires)
          ? { parts: s.parts, wires: s.wires, pins: s.pins ?? {}, powered: s.powered ?? true, flow: s.flow ?? true }
          : { ...blank, powered: true, flow: true }),
      });
    },
    freeBoard: "uno",
    freeBoardLoaded: false,
    loadFreeBoard: () => {
      if (get().freeBoardLoaded) return;
      set({
        freeBoard: loadJSON<string>(FREE_BOARD_KEY, "uno") === "pico" ? "pico" : "uno",
        freeBoardLoaded: true,
      });
    },
    setFreeBoard: (freeBoard) => {
      set({ freeBoard, freeBoardLoaded: true });
      saveJSON(FREE_BOARD_KEY, freeBoard);
    },
    driven: null,
    setDriven: (driven) => set({ driven }),
    addItems: (items, replace) => {
      const blocked = blockedHoles(get().boardId);
      let parts = replace ? [] : get().parts;
      let wires = replace ? [] : get().wires;
      let added = 0;
      for (const it of items) {
        if (it.kind === "part") {
          const p = {
            ...it.part,
            id: newId(it.part.type),
            props: { ...it.part.props },
          };
          if (!canPlace(p, parts, wires, undefined, blocked)) continue;
          parts = [...parts, p];
        } else {
          const used = usedHoles(parts, wires, undefined, blocked);
          if (used.has(it.wire.a) || used.has(it.wire.b)) continue;
          wires = [...wires, { ...it.wire, id: newId("w") }];
        }
        added++;
      }
      if (added || replace) {
        commit({ parts, wires, powered: true });
        set({ selected: null, pressed: [], tool: { kind: "select" }, placedTick: get().placedTick + 1 });
      }
      return added;
    },
    tool: { kind: "select" },
    setTool: (tool) => {
      if (lastKey === "move") lastKey = null; // a picked-up part that was let go stays an undo step of its own
      set({ tool, selected: null });
    },
    rotateTool: () => {
      const t = get().tool;
      if (t.kind === "place") set({ tool: { ...t, rot: ((t.rot + 1) % 4) as 0 | 1 | 2 | 3 } });
    },
    selected: null,
    select: (selected) => set({ selected }),
    hover: null,
    setHover: (hover) => {
      if (get().hover !== hover) set({ hover });
    },
    pressed: [],
    press: (id, down) => {
      const p = get().pressed.filter((x) => x !== id);
      set({ pressed: down ? [...p, id] : p });
    },
    past: [],
    future: [],
    undo: () => {
      const s = get();
      const prev = s.past[s.past.length - 1];
      if (prev) restore(prev, s.past.slice(0, -1), [snap(s), ...s.future].slice(0, HISTORY));
    },
    redo: () => {
      const s = get();
      const next = s.future[0];
      if (next) restore(next, [...s.past, snap(s)].slice(-HISTORY), s.future.slice(1));
    },
    placedTick: 0,
    notice: null,
    noticeTick: 0,
    setNotice: (notice) => set({ notice, noticeTick: get().noticeTick + 1 }),

    placeAt: (c, r) => {
      const { tool, parts, wires, boardId } = get();
      if (tool.kind !== "place") return false;
      const part: PlacedPart = {
        id: newId(tool.type),
        type: tool.type,
        c,
        r,
        rot: tool.rot,
        props: { ...tool.props },
      };
      const blocked = blockedHoles(boardId);
      if (!canPlace(part, parts, wires, undefined, blocked)) {
        get().setNotice(
          legHoles(part).some((h) => !h)
            ? `The ${PART_DEFS[tool.type].short.toLowerCase()} doesn't fit there: a leg would land off the breadboard. Try another spot, or rotate it (R).`
            : legHoles(part).some((h) => blocked.has(h!))
              ? `A leg would land under the Pico. Its pins fill rows c to h in columns ${PICO_FIRST}–${PICO_FIRST + 19}; use rows a, b, i or j there, or columns ${PICO_FIRST + 20}–30.`
              : `A leg would land in a hole that's already used. Pick a free spot.`,
        );
        return false;
      }
      // putting down a part you picked up is one undo step with the pick-up
      commit({ parts: [...parts, part] }, lastKey === "move" ? "move" : undefined);
      lastKey = null;
      set({ selected: { kind: "part", id: part.id }, tool: { kind: "select" }, placedTick: get().placedTick + 1 });
      return true;
    },
    connect: (hole) => {
      const { tool, parts, wires, boardId } = get();
      if (tool.kind !== "wire") return;
      if (blockedHoles(boardId).has(hole)) {
        get().setNotice(
          "That hole holds a Pico pin or sits under the Pico. Use row a or b (top pins) or row i or j (bottom pins) of the same column: the strip joins it to the pin.",
        );
        return;
      }
      if (usedHoles(parts, wires).has(hole)) {
        get().setNotice("That hole is already used. Each hole holds one leg or one wire; use another hole in the same strip.");
        return;
      }
      if (!tool.start) {
        set({ tool: { ...tool, start: hole } });
        return;
      }
      if (tool.start === hole) {
        set({ tool: { ...tool, start: null } });
        return;
      }
      const w: Wire = { id: newId("w"), a: tool.start, b: hole, color: tool.color };
      commit({ wires: [...wires, w] });
      set({ tool: { ...tool, start: null }, placedTick: get().placedTick + 1 });
    },
    removeSelected: () => {
      const { selected, parts, wires, pressed } = get();
      if (!selected) return;
      if (selected.kind === "part") commit({ parts: parts.filter((p) => p.id !== selected.id) });
      else commit({ wires: wires.filter((w) => w.id !== selected.id) });
      set({ selected: null, pressed: pressed.filter((x) => x !== selected.id) });
    },
    pickUp: (id) => {
      const p = get().parts.find((x) => x.id === id);
      if (!p) return;
      commit({ parts: get().parts.filter((x) => x.id !== id) }, "move");
      set({ selected: null, tool: { kind: "place", type: p.type, props: p.props, rot: p.rot } });
    },
    rotatePart: (id) => {
      const { parts, wires, boardId } = get();
      const p = parts.find((x) => x.id === id);
      if (!p) return false;
      for (let k = 1; k < 4; k++) {
        const next = { ...p, rot: ((p.rot + k) % 4) as 0 | 1 | 2 | 3 };
        if (canPlace(next, parts, wires, id, blockedHoles(boardId))) {
          commit({ parts: parts.map((x) => (x.id === id ? next : x)) });
          return true;
        }
      }
      return false;
    },
    setProps: (id, props) => commit({ parts: get().parts.map((p) => (p.id === id ? { ...p, props: { ...p.props, ...props } } : p)) }, `props:${id}`),
    setPin: (pin, ctl) => commit({ pins: { ...get().pins, [pin]: ctl } }, `pin:${pin}`),
    setPowered: (powered) => commit({ powered }),
    setFlow: (flow) => commit({ flow }),
    clear: () => {
      commit({ parts: [], wires: [], pins: {} });
      set({ selected: null, pressed: [], tool: { kind: "select" } });
    },
    loadExample: (id) => {
      const ex = WIRE_EXAMPLES.find((e) => e.id === id);
      if (!ex) return;
      commit({ parts: ex.parts.map((p) => ({ ...p, props: { ...p.props } })), wires: ex.wires.map((w) => ({ ...w })), pins: { ...ex.pins }, powered: true });
      set({ selected: null, pressed: [], tool: { kind: "select" } });
    },
  };
});

export const partName = (p: PlacedPart) => PART_DEFS[p.type].name;
