"use client";

import dynamic from "next/dynamic";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BOARDS } from "@/data/boards";
import { WIRE_EXAMPLES } from "@/data/wireExamples";
import { describeHole } from "@/sim/breadboard";
import { PART_DEFS, type PartType } from "@/sim/parts";
import { simulate } from "@/sim/simulate";
import { blockedHoles, controllerFor, picoPinAt, type BenchBoard } from "@/sim/bench";
import { useWireStore } from "@/store/useWireStore";
import { useBuildStore } from "@/store/useBuildStore";
import { panelIn, spring } from "@/lib/motion";
import { sfxMiss, sfxSnap } from "@/lib/sfx";
import { Checks, Inspector, PartsBin, PinsPanel, WireColors, WireInspector } from "./WirePanels";
import { PROJECTS, buildItems } from "@/data/projects";
import { buildProgress } from "@/sim/projectCheck";
import { stopSketch } from "@/lib/sketchRunner";
import { useProjectStore } from "@/store/useProjectStore";
import { CodeTab, ProjectPicker, ProjectSteps, Readout, RunButton, type StepState } from "../projects/ProjectPanel";
import { SceneBoundary } from "@/components/three/SceneBoundary";

const WireScene = dynamic(() => import("./WireScene"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm font-medium text-white/80">Setting out a breadboard…</div>,
});

type Tab = "steps" | "code" | "parts" | "pins" | "checks";

function hoverText(id: string | null, board: BenchBoard) {
  if (!id) return null;
  if (id.startsWith("uno:")) {
    const pin = BOARDS.uno.pins.find((p) => p.id === id.slice(4));
    return pin ? { title: `Uno ${pin.name}`, body: pin.tip } : null;
  }
  const pp = board === "pico" ? picoPinAt(id) : null;
  if (pp) {
    const pin = BOARDS.pico.pins.find((p) => p.id === pp.id);
    const name = pin?.name ?? pp.id;
    if (blockedHoles("pico").has(id))
      return id === pp.hole
        ? { title: `Pico pin ${pp.pad}: ${name}`, body: pin?.tip ?? "" }
        : {
            title: `Hole ${id}, under the Pico`,
            body: `The Pico covers rows c to h here. Its pin ${pp.pad} (${name}) is in hole ${pp.hole}.`,
          };
    return {
      title: `Hole ${id}: Pico ${name}`,
      body: `This strip holds the Pico's pin ${pp.pad}, so anything plugged in here connects to ${name}. ${pin?.tip ?? ""}`,
    };
  }
  return describeHole(id);
}

/** Free wiring, or (with `projects`) the guided projects on their own breadboards. */
export function WireView({ projects = false }: { projects?: boolean }) {
  const openBoard = useWireStore((s) => s.openBoard);
  const hydrateBuild = useBuildStore((s) => s.hydrate);
  const hydrateProjects = useProjectStore((s) => s.hydrate);
  const projectsHydrated = useProjectStore((s) => s.hydrated);
  const activeId = useProjectStore((s) => s.active);
  const setActive = useProjectStore((s) => s.setActive);
  const project = projects ? (PROJECTS.find((p) => p.id === activeId) ?? null) : null;
  const freeBoard = useWireStore((s) => s.freeBoard);
  const freeBoardLoaded = useWireStore((s) => s.freeBoardLoaded);
  const loadFreeBoard = useWireStore((s) => s.loadFreeBoard);
  const setFreeBoard = useWireStore((s) => s.setFreeBoard);
  const shownProject = project ?? PROJECTS[0];
  const want: BenchBoard = projects ? (shownProject.board ?? "uno") : freeBoard;
  const boardKey = projects ? `wire:project:${shownProject.id}` : want === "pico" ? "wire:pico" : "wire";
  useEffect(() => {
    hydrateBuild();
    hydrateProjects();
    loadFreeBoard();
  }, [hydrateBuild, hydrateProjects, loadFreeBoard]);
  useEffect(() => {
    if (projects ? !projectsHydrated : !freeBoardLoaded) return;
    openBoard(boardKey, want);
  }, [openBoard, boardKey, want, projects, projectsHydrated, freeBoardLoaded]);
  // leaving a project (or the mode) is like unplugging the board
  useEffect(() => () => stopSketch(), [boardKey]);

  const parts = useWireStore((s) => s.parts);
  const wires = useWireStore((s) => s.wires);
  const handPins = useWireStore((s) => s.pins);
  const driven = useWireStore((s) => s.driven);
  const pins = (projects && driven) || handPins;
  const powered = useWireStore((s) => s.powered);
  const pressed = useWireStore((s) => s.pressed);
  const tool = useWireStore((s) => s.tool);
  const setTool = useWireStore((s) => s.setTool);
  const rotateTool = useWireStore((s) => s.rotateTool);
  const selected = useWireStore((s) => s.selected);
  const select = useWireStore((s) => s.select);
  const hover = useWireStore((s) => s.hover);
  const flow = useWireStore((s) => s.flow);
  const setFlow = useWireStore((s) => s.setFlow);
  const clear = useWireStore((s) => s.clear);
  const loadExample = useWireStore((s) => s.loadExample);
  const press = useWireStore((s) => s.press);
  const notice = useWireStore((s) => s.notice);
  const noticeTick = useWireStore((s) => s.noticeTick);
  const setNotice = useWireStore((s) => s.setNotice);
  const placedTick = useWireStore((s) => s.placedTick);
  const removeSelected = useWireStore((s) => s.removeSelected);
  const rotatePart = useWireStore((s) => s.rotatePart);
  const undo = useWireStore((s) => s.undo);
  const redo = useWireStore((s) => s.redo);
  const canUndo = useWireStore((s) => s.past.length > 0);
  const canRedo = useWireStore((s) => s.future.length > 0);
  const sound = useBuildStore((s) => s.sound);
  const reduced = !!useReducedMotion();

  const boardId = useWireStore((s) => s.boardId);
  const pico = boardId === "pico";
  const sim = useMemo(
    () => simulate({ parts, wires, pins, powered, pressed, controller: controllerFor(boardId) }),
    [parts, wires, pins, powered, pressed, boardId],
  );
  const [tabState, setTabState] = useState<{ tab: Tab; dangers: number; sel: string | null }>({ tab: projects ? "steps" : "parts", dangers: 0, sel: null });
  const setTab = (t: Tab) => setTabState((s) => ({ ...s, tab: t }));
  const [resetTick, setResetTick] = useState(0);
  const [examplesOpen, setExamplesOpen] = useState(false);

  // sounds
  const firstTick = useRef(placedTick);
  useEffect(() => {
    if (placedTick !== firstTick.current && sound) sfxSnap();
  }, [placedTick, sound]);
  useEffect(() => {
    if (noticeTick && notice && sound) sfxMiss();
  }, [noticeTick, notice, sound]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(id);
  }, [notice, noticeTick, setNotice]);

  // let go of any held button anywhere on the page
  useEffect(() => {
    const up = () => useWireStore.getState().pressed.forEach((id) => press(id, false));
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [press]);

  // keyboard: R rotates, Esc cancels, Delete removes, Ctrl/⌘+Z undoes, Ctrl/⌘+Shift+Z or Ctrl+Y redoes
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, select, textarea")) return;
      const s = useWireStore.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.altKey && (e.key === "z" || e.key === "Z")) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && !e.altKey && (e.key === "y" || e.key === "Y")) {
        e.preventDefault();
        redo();
        return;
      }
      if (mod) return;
      if (e.key === "r" || e.key === "R") {
        if (s.tool.kind === "place") rotateTool();
        else if (s.selected?.kind === "part") rotatePart(s.selected.id);
      } else if (e.key === "Escape") {
        setTool({ kind: "select" });
        select(null);
      } else if ((e.key === "Delete" || e.key === "Backspace") && s.selected) {
        e.preventDefault();
        removeSelected();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [rotateTool, rotatePart, setTool, select, removeSelected, undo, redo]);

  // a new danger brings the checks to the front; selecting something shows it
  const dangers = sim.warnings.filter((w) => w.level === "danger").length;
  const selKey = selected ? `${selected.kind}:${selected.id}` : null;
  if (dangers !== tabState.dangers || selKey !== tabState.sel) {
    const tab = dangers > tabState.dangers ? "checks" : selKey && selKey !== tabState.sel ? "parts" : tabState.tab;
    setTabState({ tab, dangers, sel: selKey });
  }
  const tab = tabState.tab;

  // guided project: which steps are done, and what the ghost preview shows
  const ran = useProjectStore((s) => (project ? s.status === "running" && s.runId === project.id : false));
  const watched = useProjectStore((s) => (project ? !!s.progress[project.id]?.watched : false));
  const showAll = useProjectStore((s) => s.showAll);
  const steps = useMemo<StepState | null>(() => {
    if (!project) return null;
    const items = buildItems(project);
    const progress = buildProgress(items, { parts, wires }, project.board ?? "uno");
    let b = 0;
    const done = project.steps.map((st) => (st.kind === "build" ? b++ < progress : st.kind === "run" ? ran || watched : watched));
    const first = done.indexOf(false);
    return { items, progress, done, built: progress === items.length, at: first === -1 ? project.steps.length : first };
  }, [project, parts, wires, ran, watched]);
  const guide = useMemo(() => {
    if (!steps || !project) return [];
    if (showAll) return steps.items.slice(steps.progress);
    return project.steps[steps.at]?.kind === "build" ? steps.items.slice(steps.progress, steps.progress + 1) : [];
  }, [steps, showAll, project]);

  // phones: the bottom sheet covers the lower page, so slide the stage up while working on it
  const stageRef = useRef<HTMLDivElement>(null);
  const bringStageIntoView = useCallback(() => {
    const el = stageRef.current;
    if (!el || window.matchMedia("(min-width: 1024px)").matches) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 92;
    if (Math.abs(window.scrollY - top) < 8) return;
    window.scrollTo({ top, behavior: reduced ? "auto" : "smooth" });
  }, [reduced]);

  const pick = (t: PartType) => {
    if (tool.kind === "place" && tool.type === t) setTool({ kind: "select" });
    else {
      setTool({ kind: "place", type: t, props: { ...PART_DEFS[t].defaults }, rot: 0 });
      bringStageIntoView();
    }
  };
  const wireTool = () => {
    if (tool.kind === "wire") setTool({ kind: "select" });
    else {
      setTool({ kind: "wire", color: "red", start: null });
      bringStageIntoView();
    }
  };

  const info = hoverText(hover, boardId);
  const selPart = selected?.kind === "part" ? parts.find((p) => p.id === selected.id) : undefined;
  const warnCount = sim.warnings.filter((w) => w.level !== "info").length;

  const hint =
    tool.kind === "place"
      ? `Placing: ${PART_DEFS[tool.type].short}. Click a hole for its first leg. R turns it, Esc cancels.`
      : tool.kind === "wire"
        ? tool.start
          ? "Now click where the wire ends. Esc cancels."
          : pico
            ? "Click a hole to start a wire. Rows a, b, i and j of columns 1–20 reach the Pico's pins."
            : "Click a hole or an Uno pin to start a wire."
        : "Click a part or wire to inspect it. Hover a hole to see what it's joined to. Ctrl+Z undoes.";

  return (
    <div className={`grid grid-cols-1 gap-4 pb-[40svh] lg:pb-0 ${projects ? "lg:grid-cols-[minmax(0,1fr)_27rem]" : "lg:grid-cols-[minmax(0,1fr)_23rem]"}`}>
      {/* stage */}
      <motion.div
        ref={stageRef}
        variants={panelIn}
        initial="hidden"
        animate="show"
        className="relative h-[46svh] min-h-[300px] overflow-hidden rounded-[28px] bg-[#5d7a92] shadow-[var(--shadow-glass)] ring-1 ring-white/40 lg:sticky lg:top-24 lg:h-[calc(100svh-12rem)] lg:min-h-[520px] lg:self-start"
      >
        <SceneBoundary>
          <WireScene sim={sim} resetTick={resetTick} reduced={reduced} guide={guide} />
        </SceneBoundary>
        {project && <Readout project={project} />}

        {/* toolbar */}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2">
          <div className="glass pointer-events-auto flex items-center gap-1 rounded-full p-1" role="toolbar" aria-label="Tools">
            <button
              onClick={() => setTool({ kind: "select" })}
              aria-pressed={tool.kind === "select"}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${tool.kind === "select" ? "bg-navy text-white" : "text-navy hover:bg-white"}`}
            >
              Select
            </button>
            <button
              onClick={wireTool}
              aria-pressed={tool.kind === "wire"}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${tool.kind === "wire" ? "bg-navy text-white" : "text-navy hover:bg-white"}`}
            >
              Wire
            </button>
            {tool.kind === "place" && (
              <button onClick={rotateTool} className="rounded-full px-3.5 py-1.5 text-sm font-semibold text-navy hover:bg-white">
                Rotate
              </button>
            )}
            <span aria-hidden className="mx-0.5 h-5 w-px bg-navy/15" />
            <button
              onClick={undo}
              disabled={!canUndo}
              aria-label="Undo"
              title="Undo (Ctrl+Z)"
              className="grid h-8 w-8 place-items-center rounded-full text-navy hover:bg-white disabled:pointer-events-none disabled:opacity-35"
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M7.5 5 3.5 9l4 4" />
                <path d="M4 9h8a4.5 4.5 0 0 1 0 9h-2" />
              </svg>
            </button>
            <button
              onClick={redo}
              disabled={!canRedo}
              aria-label="Redo"
              title="Redo (Ctrl+Shift+Z)"
              className="grid h-8 w-8 place-items-center rounded-full text-navy hover:bg-white disabled:pointer-events-none disabled:opacity-35"
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12.5 5l4 4-4 4" />
                <path d="M16 9H8a4.5 4.5 0 0 0 0 9h2" />
              </svg>
            </button>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              onClick={() => setFlow(!flow)}
              aria-pressed={flow}
              className={`pointer-events-auto flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold text-navy ${flow ? "bg-copper-light shadow-md" : "glass hover:bg-white"}`}
            >
              <span aria-hidden className={`h-2 w-2 rounded-full ${flow ? "bg-copper" : "bg-slate/40"}`} />
              Current flow
            </button>
            <button onClick={() => setResetTick((t) => t + 1)} className="glass pointer-events-auto rounded-full px-3.5 py-2 text-sm font-semibold text-navy hover:bg-white">
              Reset view
            </button>
          </div>
        </div>

        {tool.kind === "wire" && (
          <div className="glass pointer-events-auto absolute left-3 top-16 rounded-full px-3 py-2">
            <WireColors />
          </div>
        )}

        {/* notices and hover info */}
        <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-col items-start gap-2">
          <AnimatePresence>
            {notice && (
              <motion.p
                key={noticeTick}
                role="status"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={spring.snappy}
                className="glass max-w-md rounded-2xl px-3.5 py-2.5 text-[13.5px] font-semibold text-navy"
              >
                {notice}
              </motion.p>
            )}
          </AnimatePresence>
          {sim.fault && (
            <p role="alert" className="max-w-md rounded-2xl bg-danger px-3.5 py-2.5 text-[13.5px] font-bold text-white shadow-lg">
              Short circuit: power is off.
            </p>
          )}
          <div className="glass max-w-xl rounded-2xl px-3.5 py-2 text-[13px] text-navy" aria-live="polite">
            {info ? (
              <>
                <span className="font-bold">{info.title}.</span> <span className="text-slate">{info.body}</span>
              </>
            ) : (
              <span className="text-slate">{hint}</span>
            )}
          </div>
        </div>
      </motion.div>

      {/* panel: side column on desktop, bottom sheet on mobile */}
      <motion.section
        variants={panelIn}
        initial="hidden"
        animate="show"
        aria-label={projects ? "Project panel" : "Wire panel"}
        className="glass fixed inset-x-0 bottom-0 z-30 max-h-[40svh] overflow-y-auto rounded-t-[28px] px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-12px_40px_-16px_rgba(10,29,55,0.45)] lg:static lg:z-auto lg:max-h-[calc(100svh-12rem)] lg:rounded-[28px] lg:p-5 lg:shadow-[var(--shadow-glass)]"
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-navy/15 lg:hidden" aria-hidden />
        <div className={`flex items-center justify-between gap-2 ${projects ? "sticky -top-3 z-20 -mx-5 bg-[#f4f6f9]/95 px-5 py-2 backdrop-blur-md lg:-top-5 lg:-mt-5 lg:pt-5" : ""}`}>
          {projects ? (
            <div className="min-w-0">
              {project && (
                <button onClick={() => setActive(null)} className="text-[12px] font-semibold text-slate underline-offset-4 hover:text-navy hover:underline">
                  ← All projects
                </button>
              )}
              <h2 className="truncate text-lg font-extrabold tracking-[-0.02em] text-navy">{project ? project.title : "Guided projects"}</h2>
            </div>
          ) : (
            <h2 className="text-lg font-extrabold tracking-[-0.02em] text-navy">Wire a circuit</h2>
          )}
          {project && <RunButton project={project} onError={() => setTab("code")} />}
          <div className={projects ? "hidden" : "relative"}>
            <button
              onClick={() => setExamplesOpen((v) => !v)}
              aria-expanded={examplesOpen}
              className="rounded-full bg-white/75 px-3 py-1.5 text-[13px] font-semibold text-navy ring-1 ring-line hover:bg-white"
            >
              Examples
            </button>
            <AnimatePresence>
              {examplesOpen && (
                <motion.ul
                  initial={{ opacity: 0, y: -4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={spring.snappy}
                  className="absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-2xl bg-white p-1 shadow-xl ring-1 ring-line"
                >
                  {WIRE_EXAMPLES.filter((ex) => (ex.board ?? "uno") === boardId).map((ex) => (
                    <li key={ex.id}>
                      <button
                        onClick={() => {
                          loadExample(ex.id);
                          setExamplesOpen(false);
                          setTab("pins");
                        }}
                        className="w-full rounded-xl px-3 py-2 text-left hover:bg-copper-light"
                      >
                        <span className="block text-[13.5px] font-bold text-navy">{ex.name}</span>
                        <span className="block text-[12px] leading-snug text-slate">{ex.blurb}</span>
                      </button>
                    </li>
                  ))}
                  <li>
                    <button
                      onClick={() => {
                        clear();
                        setExamplesOpen(false);
                        setTab("parts");
                      }}
                      className="w-full rounded-xl px-3 py-2 text-left text-[13.5px] font-bold text-navy hover:bg-copper-light"
                    >
                      Empty breadboard
                    </button>
                  </li>
                </motion.ul>
              )}
            </AnimatePresence>
          </div>
        </div>

        {!projects && (
          <div className="mt-3 grid grid-cols-2 gap-1 rounded-full bg-navy/5 p-1" role="radiogroup" aria-label="Board">
            {(
              [
                ["uno", "Arduino Uno"],
                ["pico", "Raspberry Pi Pico"],
              ] as [BenchBoard, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                role="radio"
                aria-checked={freeBoard === id}
                onClick={() => {
                  if (freeBoard === id) return;
                  stopSketch();
                  setFreeBoard(id);
                  setExamplesOpen(false);
                }}
                className={`relative rounded-full px-2 py-1.5 text-[13px] font-semibold ${freeBoard === id ? "text-navy" : "text-slate hover:text-navy"}`}
              >
                {freeBoard === id && (
                  <motion.span layoutId="wire-board" className="absolute inset-0 rounded-full bg-white shadow-sm" transition={spring.snappy} />
                )}
                <span className="relative">{label}</span>
              </button>
            ))}
          </div>
        )}

        {projects && !project ? (
          <div className="mt-3">
            <ProjectPicker
              onPick={(id) => {
                setActive(id);
                setTab("steps");
              }}
            />
          </div>
        ) : (
        <>
        <div className={`mt-3 grid ${projects ? "grid-cols-4" : "grid-cols-3"} gap-1 rounded-full bg-navy/5 p-1`} role="tablist" aria-label="Panel">
          {(
            [
              ...(projects ? [["steps", "Steps"], ["code", "Code"]] : []),
              ["parts", "Parts"],
              ...(projects ? [] : [["pins", "Pins"]]),
              ["checks", warnCount ? `Checks (${warnCount})` : "Checks"],
            ] as [Tab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`relative rounded-full px-2 py-1.5 text-[13px] font-semibold ${tab === id ? "text-navy" : "text-slate hover:text-navy"} ${
                id === "checks" && dangers ? "text-danger" : ""
              }`}
            >
              {tab === id && <motion.span layoutId="wire-tab" className="absolute inset-0 rounded-full bg-white shadow-sm" transition={spring.snappy} />}
              <span className="relative">{label}</span>
            </button>
          ))}
        </div>

            <div className="mt-4" role="tabpanel">
              {tab === "parts" &&
                (selPart ? (
                  <>
                    <Inspector part={selPart} sim={sim} />
                    <button
                      onClick={() => select(null)}
                      className="mt-4 text-[13px] font-semibold text-slate underline-offset-4 hover:text-navy hover:underline"
                    >
                      Back to the parts
                    </button>
                  </>
                ) : selected?.kind === "wire" ? (
                  <>
                    <WireInspector id={selected.id} sim={sim} />
                    <button
                      onClick={() => select(null)}
                      className="mt-4 text-[13px] font-semibold text-slate underline-offset-4 hover:text-navy hover:underline"
                    >
                      Back to the parts
                    </button>
                  </>
                ) : (
                  <>
                    <p className="mb-3 hidden text-[13.5px] leading-relaxed text-slate lg:block">
                      {pico
                        ? "Pick a part, then click the breadboard to plug it in. The Pico's pins fill rows c to h of columns 1–20: plug parts into rows a, b, i or j there to reach a pin."
                        : "Pick a part, then click the breadboard to plug it in. Use the Wire tool to join holes and Uno pins with jumper wires."}
                    </p>
                    <PartsBin onPick={pick} />
                  </>
                ))}
              {tab === "pins" && <PinsPanel sim={sim} />}
              {tab === "checks" && <Checks sim={sim} />}
              {tab === "steps" && project && steps && <ProjectSteps project={project} state={steps} onCode={() => setTab("code")} />}
              {tab === "code" && project && <CodeTab project={project} />}
            </div>
          </>
        )}
      </motion.section>
    </div>
  );
}
