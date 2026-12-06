"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BOARDS } from "@/data/boards";
import { BUILD_PLANS } from "@/data/build";
import { useExploreStore } from "@/store/useExploreStore";
import { useBuildStore } from "@/store/useBuildStore";
import { useUiStore } from "@/store/useUiStore";
import { panelIn, spring } from "@/lib/motion";
import { sfxMiss, sfxPowerOn, sfxSnap } from "@/lib/sfx";
import { CopperButton } from "@/components/ui/CopperButton";
import { TraceProgress } from "@/components/ui/TraceProgress";
import { BoardCarousel } from "../explore/BoardCarousel";
import { PartIcon, PartsTray } from "./PartsTray";
import { bridge, hintFor, hits } from "./bridge";
import { buildPhase, goodCount, solderPins } from "./phase";
import { SceneBoundary } from "@/components/three/SceneBoundary";

const BuildScene = dynamic(() => import("./BuildScene"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center text-sm font-medium text-white/80">Laying out a bare circuit board…</div>
  ),
});

/** Show "Solder the rest for me" after this many good joints. */
const AUTO_AFTER = 8;

export function BuildView() {
  const router = useRouter();
  const boardId = useExploreStore((s) => s.boardId);
  const hydrateBoard = useExploreStore((s) => s.hydrateBoard);
  const resetView = useExploreStore((s) => s.resetView);
  const hydrate = useBuildStore((s) => s.hydrate);
  useEffect(() => {
    hydrateBoard();
    hydrate();
  }, [hydrateBoard, hydrate]);

  const board = BOARDS[boardId];
  const plan = BUILD_PLANS[boardId];
  const build = useBuildStore((s) => s.builds[boardId]);
  const placed = useMemo(() => build?.placed ?? [], [build]);
  const joints = useMemo(() => build?.joints ?? {}, [build]);
  const pins = useMemo(() => solderPins(board), [board]);
  const phase = buildPhase(plan, placed, joints, pins.length);
  const good = goodCount(joints);
  const cold = Object.values(joints).filter((s) => s === "cold").length;

  const place = useBuildStore((s) => s.place);
  const setJoints = useBuildStore((s) => s.setJoints);
  const reset = useBuildStore((s) => s.reset);
  const sound = useBuildStore((s) => s.sound);
  const toggleSound = useBuildStore((s) => s.toggleSound);
  const lastPlaced = useBuildStore((s) => s.lastPlaced);
  const miss = useBuildStore((s) => s.miss);
  const setMiss = useBuildStore((s) => s.setMiss);
  const celebrate = useBuildStore((s) => s.celebrate);

  const remaining = plan.steps.filter((s) => !placed.includes(s.id));
  const lastStep = plan.steps.find((s) => s.id === lastPlaced && placed.includes(s.id));

  /* ---- placing ---- */
  const [armed, setArmed] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ step: string; x: number; y: number } | null>(null);
  // on phones the bottom sheet covers the lower part of the page:
  // slide the stage up under the header so the whole board is in view
  const stageRef = useRef<HTMLDivElement>(null);
  const bringStageIntoView = useCallback(() => {
    const el = stageRef.current;
    if (!el || typeof window === "undefined" || window.matchMedia("(min-width: 1024px)").matches) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 92;
    if (Math.abs(window.scrollY - top) < 8) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top, behavior: reduce ? "auto" : "smooth" });
  }, []);
  const arm = useCallback(
    (id: string | null) => {
      setArmed(id);
      if (id) bringStageIntoView();
    },
    [bringStageIntoView],
  );
  const stepName = (id: string) => plan.steps.find((s) => s.id === id)?.name ?? "part";

  const tryPlace = useCallback(
    (step: string, clientX: number, clientY: number) => {
      const p = bridge.pick?.(clientX, clientY) ?? null;
      const fp = bridge.footprints.get(step);
      if (fp && p && hits(fp, p)) {
        place(boardId, step);
        if (sound) sfxSnap();
      } else {
        setMiss({ step, hint: fp ? hintFor(stepName(step), fp, p) : `Drop the ${stepName(step)} onto the board.` });
        if (sound) sfxMiss();
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [boardId, place, setMiss, sound, plan],
  );
  const autoPlace = useCallback(
    (step: string) => {
      place(boardId, step);
      if (sound) sfxSnap();
    },
    [boardId, place, sound],
  );

  // tap a part, then tap the board
  const onStagePointerUp = (e: React.PointerEvent) => {
    if (!armed) return;
    const t = e.target as HTMLElement;
    if (t.tagName !== "CANVAS") return;
    tryPlace(armed, e.clientX, e.clientY);
    setArmed(null);
  };

  useEffect(() => {
    if (phase === "solder") bringStageIntoView();
  }, [phase, bringStageIntoView]);

  // the hint and glow fade after a while
  useEffect(() => {
    if (!miss) return;
    const id = setTimeout(() => setMiss(null), 5000);
    return () => clearTimeout(id);
  }, [miss, setMiss]);

  // "what this does" card for the part that just snapped in
  const [cardFor, setCardFor] = useState<string | null>(null);
  useEffect(() => {
    if (!lastStep) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCardFor(lastStep.id);
    const id = setTimeout(() => setCardFor(null), 7000);
    return () => clearTimeout(id);
  }, [lastStep]);
  const card = plan.steps.find((s) => s.id === cardFor);

  /* ---- finishing ---- */
  const prev = useRef<{ board: string; phase: string } | null>(null);
  useEffect(() => {
    const p = prev.current;
    if (p && p.board === boardId && p.phase !== "done" && phase === "done") {
      celebrate();
      if (sound) sfxPowerOn();
    }
    prev.current = { board: boardId, phase };
  }, [boardId, phase, celebrate, sound]);

  // switching boards clears transient UI
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setArmed(null);
    setCardFor(null);
    setMiss(null);
  }, [boardId, setMiss]);

  const solderAll = () => {
    const all: Record<number, "good"> = {};
    pins.forEach((_, i) => (all[i] = "good"));
    setJoints(boardId, all);
  };
  const goExplore = () => {
    useUiStore.getState().setMode("explore");
    router.replace("/lab?mode=explore", { scroll: false });
  };

  const stepLabel =
    plan.solder === "none"
      ? "Place the parts"
      : phase === "place"
        ? "Step 1 of 2 · Place the parts"
        : phase === "solder"
          ? "Step 2 of 2 · Solder the pins"
          : "Finished";

  return (
    <div className="grid grid-cols-1 gap-4 pb-[34svh] lg:grid-cols-[minmax(0,1fr)_22rem] lg:pb-0">
      <div className="min-w-0 lg:col-span-2">
        <BoardCarousel />
      </div>

      {/* stage */}
      <motion.div
        variants={panelIn}
        initial="hidden"
        animate="show"
        ref={stageRef}
        onPointerUp={onStagePointerUp}
        className="relative h-[52svh] min-h-[340px] overflow-hidden rounded-[28px] bg-[#5d7a92] shadow-[var(--shadow-glass)] ring-1 ring-white/40 lg:sticky lg:top-24 lg:h-[calc(100svh-17rem)] lg:min-h-[480px] lg:self-start"
      >
        <SceneBoundary>
          <BuildScene />
        </SceneBoundary>

        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <div className="glass pointer-events-auto rounded-full px-4 py-2 text-sm font-semibold text-navy" aria-live="polite">
            {board.short} · {stepLabel}
          </div>
          <div className="flex gap-2">
            <button
              onClick={toggleSound}
              aria-pressed={sound}
              aria-label={sound ? "Sound on" : "Sound off"}
              className="glass pointer-events-auto grid h-9 w-9 place-items-center rounded-full text-navy hover:bg-white"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M4 9h4l5-4v14l-5-4H4z" />
                {sound ? <path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" /> : <path d="M16 9l5 6M21 9l-5 6" />}
              </svg>
            </button>
            <button onClick={resetView} className="glass pointer-events-auto rounded-full px-4 py-2 text-sm font-semibold text-navy hover:bg-white">
              Reset view
            </button>
          </div>
        </div>

        {/* toasts: hint after a wrong drop, or what the new part does */}
        <div className="pointer-events-none absolute bottom-3 left-3 max-w-[min(22rem,calc(100%-24px))] sm:bottom-auto sm:top-16">
          <AnimatePresence mode="wait">
            {miss ? (
              <motion.div
                key={`miss-${miss.step}-${miss.hint}`}
                role="status"
                initial={{ opacity: 0, y: 10, filter: "blur(6px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: 6 }}
                transition={spring.panel}
                className="glass rounded-3xl p-4"
              >
                <p className="text-[14.5px] font-semibold leading-snug text-navy">{miss.hint}</p>
              </motion.div>
            ) : card && phase === "place" ? (
              <motion.div
                key={`card-${card.id}`}
                role="status"
                initial={{ opacity: 0, y: 10, filter: "blur(6px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: 6 }}
                transition={spring.panel}
                className="glass rounded-3xl p-4"
              >
                <div className="flex items-center gap-2">
                  <PartIcon id={card.id} />
                  <p className="font-bold text-navy">{card.name}</p>
                </div>
                <p className="mt-1.5 text-[14px] leading-relaxed text-slate">{card.card}</p>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        <p className="pointer-events-none absolute bottom-3 left-4 hidden text-[13px] font-medium text-white/85 sm:block">
          {phase === "place"
            ? "Drag a part from the tray onto its spot. Drag the board to turn it."
            : phase === "solder"
              ? "Press and hold on a pad. Keep holding and slide along a row to solder several."
              : `Drag to turn the board. ${plan.alive ?? "The power LED is on."}`}
        </p>
      </motion.div>

      {/* panel: side column on desktop, bottom sheet on mobile */}
      <motion.section
        variants={panelIn}
        initial="hidden"
        animate="show"
        aria-label="Build steps"
        className="glass fixed inset-x-0 bottom-0 z-30 max-h-[38svh] overflow-y-auto rounded-t-[28px] px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-12px_40px_-16px_rgba(10,29,55,0.45)] lg:static lg:z-auto lg:max-h-none lg:rounded-[28px] lg:p-6 lg:shadow-[var(--shadow-glass)]"
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-navy/15 lg:hidden" aria-hidden />
        <AnimatePresence mode="wait" initial={false}>
          {phase === "place" && (
            <motion.div key="place" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={spring.snappy}>
              <h2 className="text-lg font-extrabold tracking-[-0.02em] text-navy">Place the parts</h2>
              <p className="mt-1 hidden text-[14px] leading-relaxed text-slate lg:block">
                Start from a bare {board.short}. Drag each part onto its spot. In a factory a pick-and-place machine does this, and the
                tiny resistors and capacitors are already on.
              </p>
              <div className="my-3 lg:my-4">
                <TraceProgress value={placed.length} max={plan.steps.length} label="Parts placed" />
              </div>
              <PartsTray steps={remaining} armed={armed} onArm={arm} onDragChange={setDrag} tryPlace={tryPlace} autoPlace={autoPlace} />
              {armed && (
                <p className="mt-2 text-[13px] font-medium text-copper-deep">Now tap the board where the {stepName(armed)} goes.</p>
              )}
            </motion.div>
          )}

          {phase === "solder" && (
            <motion.div key="solder" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={spring.snappy}>
              <h2 className="text-lg font-extrabold tracking-[-0.02em] text-navy">Solder the pins</h2>
              <p className="mt-1 hidden text-[14px] leading-relaxed text-slate lg:block">{plan.solderIntro}</p>
              <p className="mt-1 text-[13.5px] leading-snug text-slate lg:hidden">Press and hold each pad until the solder turns into a shiny cone.</p>
              <div className="my-3 lg:my-4">
                <TraceProgress value={good} max={pins.length} label="Joints soldered" />
              </div>
              <p className="hidden text-[14px] leading-relaxed text-slate lg:block">
                Press and hold on a pad until the solder flows into a shiny cone. Let go too early and you get a dull, lumpy{" "}
                <span className="font-semibold text-navy">cold joint</span> that may not conduct. Hold it again to fix it.
              </p>
              {cold > 0 && (
                <p className="mt-3 rounded-2xl bg-copper-light px-3 py-2 text-[13.5px] font-semibold text-copper-deep" role="status">
                  {cold} cold {cold === 1 ? "joint" : "joints"} to redo.
                </p>
              )}
              {good >= Math.min(AUTO_AFTER, pins.length) && good < pins.length && (
                <div className="mt-4">
                  <CopperButton variant="glass" onClick={solderAll} className="w-full">
                    Solder the rest for me
                  </CopperButton>
                </div>
              )}
            </motion.div>
          )}

          {phase === "done" && (
            <motion.div key="done" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={spring.snappy}>
              <h2 className="text-lg font-extrabold tracking-[-0.02em] text-navy">It&apos;s alive!</h2>
              <p className="mt-1 text-[14px] leading-relaxed text-slate">
                {plan.alive ?? "The power LED is on."} You placed {plan.steps.length} parts
                {plan.solder === "none" ? "" : ` and soldered ${pins.length} joints`}.
                {plan.solder === "none" ? ` ${plan.solderIntro}` : ""}
              </p>
              <div className="mt-4 flex flex-col gap-2">
                <CopperButton onClick={goExplore} className="w-full">
                  Explore this board
                </CopperButton>
                <CopperButton variant="glass" onClick={() => reset(boardId)} className="w-full">
                  Build it again
                </CopperButton>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {phase !== "done" && placed.length > 0 && (
          <button
            onClick={() => reset(boardId)}
            className="mt-4 text-[13px] font-semibold text-slate underline-offset-4 hover:text-navy hover:underline"
          >
            Start this board over
          </button>
        )}
      </motion.section>

      {/* the part name follows the pointer while dragging */}
      {drag && (
        <div
          aria-hidden
          className="glass pointer-events-none fixed z-50 flex items-center gap-2 rounded-full px-3 py-1.5 text-[13px] font-semibold text-navy"
          style={{ left: drag.x + 14, top: drag.y + 14 }}
        >
          <PartIcon id={drag.step} />
          {stepName(drag.step)}
        </div>
      )}
    </div>
  );
}
