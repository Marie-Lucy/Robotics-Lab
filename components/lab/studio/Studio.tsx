"use client";

import dynamic from "next/dynamic";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BOARDS } from "@/data/boards";
import { spring } from "@/lib/motion";
import { useExploreStore } from "@/store/useExploreStore";
import { useUiStore } from "@/store/useUiStore";
import { useWireStore } from "@/store/useWireStore";
import { REEL, SHOTS, shotById, studioClock, type ShotId } from "./shots";
import type { StudioCircuit } from "./StudioScene";
import { SceneBoundary } from "@/components/three/SceneBoundary";

const StudioScene = dynamic(() => import("./StudioScene"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm font-medium text-white/80">Setting up the studio…</div>,
});

type Frame = "full" | "vertical";

/** Thin progress line for the current shot, drawn from the shot clock every frame. */
function ShotProgress() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const c = studioClock;
      if (bar.current) bar.current.style.transform = `scaleX(${c.duration ? Math.min(1, c.t / c.duration) : 0})`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="h-1 w-full overflow-hidden rounded-full bg-white/15" aria-hidden>
      <div ref={bar} className="current-flow h-full origin-left rounded-full" style={{ transform: "scaleX(0)" }} />
    </div>
  );
}

/**
 * Recording studio: a clean full-screen scene for filming the lab.
 * Shots play on a clock, the UI hides with one toggle (H), and a 9:16 frame
 * composes shots for vertical video.
 */
export function Studio() {
  const setStudio = useUiStore((s) => s.setStudio);
  const mode = useUiStore((s) => s.mode);
  const boardId = useExploreStore((s) => s.boardId);
  const parts = useWireStore((s) => s.parts);
  const wires = useWireStore((s) => s.wires);
  const pins = useWireStore((s) => s.pins);
  const reduced = !!useReducedMotion();

  // Wire and Projects: the orbit circles your circuit. Explore and Build: the current board.
  const circuit = useMemo<StudioCircuit | null>(
    () => ((mode === "wire" || mode === "projects") && parts.length ? { parts, wires, pins } : null),
    [mode, parts, wires, pins],
  );
  const subject = circuit ? "your circuit" : `the ${BOARDS[boardId].name}`;

  const [shot, setShot] = useState<ShotId>("orbit");
  const [run, setRun] = useState(0);
  const [reel, setReel] = useState<number | null>(null);
  const [frame, setFrame] = useState<Frame>("full");
  const [hidden, setHidden] = useState(false);
  const [hint, setHint] = useState(false);
  const [fs, setFs] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  const play = useCallback((id: ShotId, fromReel: number | null = null) => {
    const s = shotById(id);
    Object.assign(studioClock, { t: 0, duration: s.duration, loop: !!s.loop, playing: true });
    setShot(id);
    setReel(fromReel);
    setRun((r) => r + 1);
  }, []);

  // open on the orbit; under reduced motion it waits for a press
  useEffect(() => {
    const s = shotById("orbit");
    Object.assign(studioClock, { t: 0, duration: s.duration, loop: true, playing: !reduced });
    return () => {
      studioClock.playing = false;
    };
  }, [reduced]);

  const onEnd = useCallback(() => {
    if (reel === null) return;
    const next = reel + 1;
    if (next < REEL.length) play(REEL[next], next);
    else setReel(null);
  }, [reel, play]);

  // hiding the UI shows a short hint, then nothing at all
  const hide = useCallback((on: boolean) => {
    setHidden(on);
    setHint(on);
  }, []);
  useEffect(() => {
    if (!hint) return;
    const id = setTimeout(() => setHint(false), 1600);
    return () => clearTimeout(id);
  }, [hint]);

  const close = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    setStudio(false);
  }, [setStudio]);

  const toggleFs = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void root.current?.requestFullscreen?.().catch(() => {});
  };
  useEffect(() => {
    const on = () => setFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const canFs = typeof document !== "undefined" && !!document.fullscreenEnabled;

  // keys: H hides/shows the UI, Esc shows it (or closes), Space replays, 1–6 pick a shot, V the 9:16 frame
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "h") hide(!hidden);
      else if (k === "escape") {
        if (document.fullscreenElement) return; // the browser leaves full screen first
        if (hidden) hide(false);
        else close();
      } else if (k === " ") {
        e.preventDefault();
        play(shot);
      } else if (k === "v") setFrame((f) => (f === "full" ? "vertical" : "full"));
      else {
        const s = SHOTS.find((x) => x.key === k);
        if (s) play(s.id);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [hidden, hide, close, play, shot]);

  // no page scroll behind the studio
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const cur = shotById(shot);

  return (
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label="Recording studio"
      className={`fixed inset-0 z-[80] grid place-items-center bg-[#0A1D37] ${hidden ? "cursor-none" : ""}`}
      onDoubleClick={() => hidden && hide(false)}
    >
      {/* the frame that gets recorded */}
      <div
        className={
          frame === "vertical"
            ? "relative aspect-[9/16] h-full max-h-[100svh] max-w-full overflow-hidden"
            : "relative h-full w-full overflow-hidden"
        }
      >
        <SceneBoundary>
          <StudioScene shot={shot} run={run} boardId={boardId} circuit={circuit} onEnd={onEnd} />
        </SceneBoundary>
      </div>

      <AnimatePresence>
        {hint && (
          <motion.p
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={spring.snappy}
            className="pointer-events-none absolute left-1/2 top-5 -translate-x-1/2 rounded-full bg-black/45 px-4 py-2 text-[13px] font-semibold text-white"
          >
            UI hidden. Press H, or double-click, to bring it back.
          </motion.p>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {!hidden && (
          <motion.div
            key="ui"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.15 } }}
            className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 sm:p-5"
          >
            {/* top bar */}
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="glass pointer-events-auto rounded-2xl px-4 py-2.5">
                <h2 className="flex items-center gap-2 text-[15px] font-extrabold text-navy">
                  <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-copper" />
                  Recording studio
                </h2>
                <p className="text-[12.5px] text-slate">
                  {cur.label}: {cur.id === "orbit" ? `around ${subject}` : cur.blurb}
                </p>
              </div>
              <div className="pointer-events-auto flex flex-wrap justify-end gap-2">
                <button
                  onClick={() => setFrame((f) => (f === "full" ? "vertical" : "full"))}
                  aria-pressed={frame === "vertical"}
                  className={`rounded-full px-3.5 py-2 text-sm font-semibold text-navy ${frame === "vertical" ? "bg-copper-light shadow-md" : "glass hover:bg-white"}`}
                >
                  9:16 frame
                </button>
                {canFs && (
                  <button onClick={toggleFs} aria-pressed={fs} className="glass rounded-full px-3.5 py-2 text-sm font-semibold text-navy hover:bg-white">
                    {fs ? "Exit full screen" : "Full screen"}
                  </button>
                )}
                <button onClick={() => hide(true)} className="rounded-full bg-navy px-3.5 py-2 text-sm font-semibold text-white shadow-md hover:bg-navy-2">
                  Hide UI <kbd className="ml-1 rounded bg-white/15 px-1.5 font-mono text-[11px]">H</kbd>
                </button>
                <button onClick={close} aria-label="Close the recording studio" className="glass rounded-full px-3.5 py-2 text-sm font-semibold text-navy hover:bg-white">
                  Close
                </button>
              </div>
            </div>

            {/* shot bar */}
            <div className="glass pointer-events-auto mx-auto w-full max-w-4xl rounded-[24px] p-2.5 sm:p-3">
              <div className="mb-2.5 px-1">
                <ShotProgress />
              </div>
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto" role="toolbar" aria-label="Shots">
                {SHOTS.map((s) => {
                  const on = s.id === shot;
                  return (
                    <motion.button
                      key={s.id}
                      whileTap={{ scale: 0.95 }}
                      transition={spring.snappy}
                      onClick={() => play(s.id)}
                      aria-pressed={on}
                      title={`${s.blurb} (key ${s.key})`}
                      className={`flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2 text-[13.5px] font-semibold ${
                        on ? "bg-navy text-white" : "bg-white/70 text-navy ring-1 ring-line hover:bg-white"
                      }`}
                    >
                      <span className={`font-mono text-[11px] ${on ? "text-copper-light" : "text-slate"}`}>{s.key}</span>
                      {s.label}
                    </motion.button>
                  );
                })}
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  transition={spring.snappy}
                  onClick={() => play(REEL[0], 0)}
                  aria-pressed={reel !== null}
                  className="flex shrink-0 items-center gap-1.5 rounded-full bg-copper px-4 py-2 text-[13.5px] font-bold text-navy shadow-md hover:bg-[#d08a57]"
                >
                  <svg viewBox="0 0 16 16" className="h-3 w-3" aria-hidden fill="currentColor">
                    <path d="M4 2.5v11l9.5-5.5z" />
                  </svg>
                  {reel !== null ? `Playing ${reel + 1} of ${REEL.length}` : "Play all"}
                </motion.button>
              </div>
              <p className="mt-2 hidden px-1 text-[12px] text-slate sm:block">
                Keys: 1–6 pick a shot, Space replays, V switches the 9:16 frame, H hides everything. Start your screen recorder, hide the UI, then press a number.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
