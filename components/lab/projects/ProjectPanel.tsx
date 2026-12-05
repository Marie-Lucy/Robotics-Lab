"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef } from "react";
import { PROJECTS, type Project } from "@/data/projects";
import { spring } from "@/lib/motion";
import { clearSerial, runSketch, stopSketch } from "@/lib/sketchRunner";
import { useProjectStore } from "@/store/useProjectStore";
import { useWireStore } from "@/store/useWireStore";
import { CodeEditor } from "./CodeEditor";
import type { BuildItem } from "@/sim/projectCheck";

const NO_NOTES: string[] = [];

export type StepState = { done: boolean[]; at: number; built: boolean; items: BuildItem[]; progress: number };

const GROUPS = [
  { board: "uno", title: "Arduino Uno", lang: "C++ sketches" },
  { board: "pico", title: "Raspberry Pi Pico", lang: "MicroPython" },
] as const;

/** The list of projects, Uno ones first, then the Pico ones. */
export function ProjectPicker({ onPick }: { onPick: (id: string) => void }) {
  const progress = useProjectStore((s) => s.progress);
  return (
    <div>
      <p className="text-[13.5px] leading-relaxed text-slate">
        Build a real circuit step by step, then run real code on it: an Arduino sketch on the Uno, or MicroPython on the Pico. Each project has its own
        breadboard, saved as you go.
      </p>
      {GROUPS.map((g) => (
        <section key={g.board} className="mt-4" aria-label={`${g.title} projects`}>
          <h3 className="flex items-baseline justify-between text-[12px] font-bold uppercase tracking-wide text-navy">
            {g.title}
            <span className="font-semibold normal-case tracking-normal text-slate">{g.lang}</span>
          </h3>
          <ol className="mt-2 flex flex-col gap-2">
            {PROJECTS.filter((p) => (p.board ?? "uno") === g.board).map((p, i) => {
              const done = !!progress[p.id]?.watched;
              return (
                <li key={p.id}>
                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    transition={spring.snappy}
                    onClick={() => onPick(p.id)}
                    className="flex w-full items-start gap-3 rounded-2xl bg-white/75 px-3.5 py-3 text-left ring-1 ring-line hover:bg-white"
                  >
                    <span
                      className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-bold ${done ? "bg-copper text-white" : "bg-navy/8 text-navy"}`}
                      aria-hidden
                    >
                      {done ? "✓" : i + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[14px] font-bold text-navy">
                        {p.title}
                        {done && <span className="sr-only"> (done)</span>}
                      </span>
                      <span className="block text-[12.5px] leading-snug text-slate">{p.blurb}</span>
                      <span className="mt-1 block text-[11.5px] font-semibold uppercase tracking-wide text-copper">About {p.minutes} min</span>
                    </span>
                  </motion.button>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}

/** Run / Stop, always in reach at the top of the panel. */
export function RunButton({ project, onError }: { project: Project; onError: () => void }) {
  const status = useProjectStore((s) => s.status);
  const runId = useProjectStore((s) => s.runId);
  const stale = useProjectStore((s) => s.stale);
  const running = status === "running" && runId === project.id;
  return (
    <div className="flex items-center gap-2">
      <motion.button
        whileTap={{ scale: 0.95 }}
        transition={spring.snappy}
        onClick={() => {
          if (running && !stale) stopSketch();
          else if (!runSketch(project.id)) onError();
        }}
        className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-[14px] font-bold shadow-md ${
          running && !stale ? "bg-navy text-white" : "bg-copper text-white hover:bg-[#b56d3b]"
        }`}
      >
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden fill="currentColor">
          {running && !stale ? <rect x="3" y="3" width="10" height="10" rx="1.5" /> : <path d="M4 2.5v11l9.5-5.5z" />}
        </svg>
        {running ? (stale ? (project.board === "pico" ? "Run again" : "Upload again") : "Stop") : "Run"}
      </motion.button>
      {running && stale && (
        <button onClick={stopSketch} className="rounded-full px-3 py-2 text-[13px] font-semibold text-navy ring-1 ring-line hover:bg-white">
          Stop
        </button>
      )}
    </div>
  );
}

function Check({ done, current, n }: { done: boolean; current: boolean; n: number }) {
  return (
    <span
      aria-hidden
      className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-bold transition-colors ${
        done ? "bg-copper text-white" : current ? "bg-navy text-white" : "bg-navy/8 text-slate"
      }`}
    >
      {done ? "✓" : n}
    </span>
  );
}

/** The step-by-step guide. */
export function ProjectSteps({ project, state, onCode }: { project: Project; state: StepState; onCode: () => void }) {
  const addItems = useWireStore((s) => s.addItems);
  const setNotice = useWireStore((s) => s.setNotice);
  const clear = useWireStore((s) => s.clear);
  const showAll = useProjectStore((s) => s.showAll);
  const setShowAll = useProjectStore((s) => s.setShowAll);
  const restart = useProjectStore((s) => s.restart);
  const watched = useProjectStore((s) => !!s.progress[project.id]?.watched);
  const status = useProjectStore((s) => s.status);
  const current = state.at;
  const nextProject = PROJECTS[PROJECTS.findIndex((p) => p.id === project.id) + 1];
  const what = project.board === "pico" ? "program" : "sketch";
  const setActive = useProjectStore((s) => s.setActive);

  const placeOne = () => {
    const item = state.items[state.progress];
    if (!item) return;
    if (!addItems([item])) setNotice("Something is already in those holes. Move it, or use “Build it all for me” to start this circuit fresh.");
  };

  const curRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    curRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [current]);

  return (
    <div>
      <p className="text-[13.5px] leading-relaxed text-slate">{project.intro}</p>
      <details className="mt-3 rounded-2xl bg-white/60 px-3.5 py-2.5 ring-1 ring-line">
        <summary className="cursor-pointer text-[13px] font-bold text-navy">Parts and what you&apos;ll learn</summary>
        <ul className="mt-2 list-disc pl-5 text-[13px] text-slate">
          {project.partsList.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <ul className="mt-2 list-disc pl-5 text-[13px] text-navy">
          {project.learn.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </details>

      <ol className="mt-4 flex flex-col gap-1.5" aria-label="Steps">
        {project.steps.map((s, i) => {
          const done = state.done[i];
          const isCur = i === current;
          return (
            <li
              key={i}
              ref={isCur ? curRef : undefined}
              aria-current={isCur ? "step" : undefined}
              className={`rounded-2xl px-3 py-2.5 transition-colors ${isCur ? "bg-white shadow-sm ring-1 ring-copper/50" : ""}`}
            >
              <div className="flex items-start gap-2.5">
                <Check done={done} current={isCur} n={i + 1} />
                <div className="min-w-0 flex-1">
                  <p className={`text-[13.5px] font-bold leading-snug ${done && !isCur ? "text-slate" : "text-navy"}`}>
                    {s.title}
                    {done && <span className="sr-only"> (done)</span>}
                  </p>
                  <AnimatePresence initial={false}>
                    {isCur && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={spring.panel} className="overflow-hidden">
                        <p className="mt-1 text-[13px] leading-relaxed text-slate">{s.detail}</p>
                        {s.kind === "build" && (
                          <button onClick={placeOne} className="mt-2 rounded-full px-3 py-1.5 text-[12.5px] font-semibold text-navy ring-1 ring-line hover:bg-copper-light">
                            Place it for me
                          </button>
                        )}
                        {s.kind === "run" && (
                          <button onClick={onCode} className="mt-2 rounded-full px-3 py-1.5 text-[12.5px] font-semibold text-navy ring-1 ring-line hover:bg-copper-light">
                            Open the code
                          </button>
                        )}
                        {s.kind === "watch" && !state.built && (
                          <p className="mt-2 rounded-xl bg-copper-light px-3 py-2 text-[12.5px] font-semibold text-navy">Finish the wiring steps above first.</p>
                        )}
                        {s.kind === "watch" && state.built && status !== "running" && (
                          <p className="mt-2 rounded-xl bg-copper-light px-3 py-2 text-[12.5px] font-semibold text-navy">
                            The {what} isn&apos;t running. Press Run.
                          </p>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <AnimatePresence>
        {watched && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={spring.panel}
            className="mt-4 rounded-2xl bg-navy px-4 py-3.5 text-white"
            role="status"
          >
            <p className="text-[15px] font-extrabold">Project complete</p>
            <p className="mt-1 text-[13px] leading-relaxed text-white/85">{project.done}</p>
            <p className="mt-3 text-[12px] font-bold uppercase tracking-wide text-copper-light">Try this next</p>
            <ul className="mt-1 list-disc pl-5 text-[13px] text-white/85">
              {project.tryThis.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            {nextProject && (
              <button onClick={() => setActive(nextProject.id)} className="mt-3 rounded-full bg-copper px-4 py-2 text-[13px] font-bold text-white hover:bg-[#b56d3b]">
                Next: {nextProject.title}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {state.items.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <label className="flex cursor-pointer items-center gap-2 text-[13px] font-semibold text-navy">
            <input type="checkbox" role="switch" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="h-5 w-9 accent-[#C47A45]" />
            Show full wiring
          </label>
          <button
            onClick={() => {
              stopSketch();
              addItems(state.items, true);
            }}
            className="ml-auto rounded-full px-3 py-1.5 text-[12.5px] font-semibold text-navy ring-1 ring-line hover:bg-white"
          >
            Build it all for me
          </button>
          <button
            onClick={() => {
              stopSketch();
              clear();
              restart(project.id);
            }}
            className="rounded-full px-3 py-1.5 text-[12.5px] font-semibold text-slate hover:text-navy"
          >
            Start over
          </button>
        </div>
      )}
    </div>
  );
}

/** Serial Monitor: what the sketch printed with Serial.print. */
export function SerialMonitor({ pico = false }: { pico?: boolean }) {
  const serial = useProjectStore((s) => s.serial);
  const partial = useProjectStore((s) => s.serialPartial);
  const box = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  useEffect(() => {
    const el = box.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [serial, partial]);
  const lines = partial ? [...serial, partial] : serial;
  return (
    <div className="mt-4">
      <div className="flex items-center justify-between">
        <h3 className="text-[13px] font-bold text-navy">{pico ? "Shell output" : "Serial Monitor"}</h3>
        <button onClick={clearSerial} className="rounded-full px-2.5 py-1 text-[12px] font-semibold text-slate hover:text-navy">
          Clear
        </button>
      </div>
      <div
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
        }}
        role="log"
        aria-live="off"
        aria-label={pico ? "Shell output" : "Serial Monitor output"}
        className="mt-1.5 h-36 overflow-y-auto rounded-2xl bg-[#0A1D37] px-3 py-2 font-mono text-[12px] leading-[1.55] text-[#dbe6f2] ring-1 ring-navy/40"
      >
        {lines.length ? (
          lines.map((l, i) => (
            <div key={i} className="whitespace-pre-wrap break-all">
              {l || " "}
            </div>
          ))
        ) : (
          <p className="text-[#8fa3b8]">
            {pico
              ? "Nothing printed yet. print(…) sends text over USB, and it shows here as it would in Thonny's shell."
              : "Nothing printed yet. Sketches print here with Serial.println(…) at 9600 baud."}
          </p>
        )}
      </div>
    </div>
  );
}

/** The Code tab: editor, errors and notes, try-this ideas, Serial Monitor. */
export function CodeTab({ project }: { project: Project }) {
  const code = useProjectStore((s) => s.code[project.id] ?? project.sketch);
  const setCode = useProjectStore((s) => s.setCode);
  const resetCode = useProjectStore((s) => s.resetCode);
  const runId = useProjectStore((s) => s.runId);
  const mine = runId === project.id;
  const error = useProjectStore((s) => (mine ? s.error : null));
  const message = useProjectStore((s) => (mine ? s.message : null));
  const notes = useProjectStore((s) => (mine ? s.notes : NO_NOTES));
  const stale = useProjectStore((s) => s.stale);
  const edited = code !== project.sketch;
  const pico = project.board === "pico";

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[12.5px] leading-snug text-slate">Change a number, like a delay or a pin, then press Run.</p>
        {edited && (
          <button onClick={() => resetCode(project.id)} className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold text-slate ring-1 ring-line hover:text-navy">
            Reset code
          </button>
        )}
      </div>
      <CodeEditor
        value={code}
        onChange={(v) => setCode(project.id, v)}
        errorLine={error?.line || null}
        label={`${project.title} ${pico ? "MicroPython program" : "sketch"}`}
        lang={pico ? "python" : "cpp"}
      />

      {error && (
        <div role="alert" className="mt-3 rounded-2xl bg-danger/10 px-3.5 py-2.5 text-[13px] leading-relaxed text-navy ring-1 ring-danger/40">
          <span className="font-bold text-danger">{error.line ? `Line ${error.line}: ` : ""}</span>
          {error.message}
        </div>
      )}
      {stale && mine && !error && (
        <p className="mt-3 rounded-2xl bg-copper-light px-3.5 py-2 text-[13px] text-navy">
          You changed the code. The board still runs the old version until you press {pico ? "Run again" : "Upload again"}.
        </p>
      )}
      {message && <p className="mt-3 rounded-2xl bg-copper-light px-3.5 py-2 text-[13px] text-navy">{message}</p>}
      {notes.map((n) => (
        <p key={n} className="mt-3 rounded-2xl bg-white/75 px-3.5 py-2 text-[13px] leading-relaxed text-navy ring-1 ring-line">
          <span className="font-bold">Note: </span>
          {n}
        </p>
      ))}

      <SerialMonitor pico={pico} />

      <div className="mt-4">
        <h3 className="text-[13px] font-bold text-navy">Try this</h3>
        <ul className="mt-1 list-disc pl-5 text-[13px] leading-relaxed text-slate">
          {project.tryThis.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** The latest number the sketch printed, in big type over the stage. */
export function Readout({ project }: { project: Project }) {
  const serial = useProjectStore((s) => s.serial);
  const running = useProjectStore((s) => s.status === "running" && s.runId === project.id);
  if (!project.readout || !running) return null;
  let value: string | null = null;
  for (let i = serial.length - 1; i >= 0 && value === null; i--) {
    const m = serial[i].match(project.readout.pattern);
    if (m) value = m[1];
  }
  if (value === null) return null;
  return (
    <div className="glass pointer-events-none absolute left-3 top-16 rounded-2xl px-4 py-2.5" aria-live="polite">
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate">{project.readout.label}</p>
      <p className="font-mono text-[28px] font-bold leading-none tabular-nums text-navy">
        {value} <span className="text-[14px] font-semibold text-slate">{project.readout.unit}</span>
      </p>
    </div>
  );
}
