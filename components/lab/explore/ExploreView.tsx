"use client";

import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";
import { BOARDS } from "@/data/boards";
import { useExploreStore } from "@/store/useExploreStore";
import { panelIn, spring } from "@/lib/motion";
import { SpecCard } from "./SpecCard";
import { LayerToggles } from "./LayerToggles";
import { PinTooltip } from "./PinTooltip";
import { BoardCarousel } from "./BoardCarousel";
import { SceneBoundary } from "@/components/three/SceneBoundary";

const ExploreScene = dynamic(() => import("./ExploreScene"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center text-sm font-medium text-white/80">Building the board in code…</div>
  ),
});

export function ExploreView() {
  const boardId = useExploreStore((s) => s.boardId);
  const hydrateBoard = useExploreStore((s) => s.hydrateBoard);
  useEffect(() => hydrateBoard(), [hydrateBoard]);
  const board = BOARDS[boardId];
  const gpioExplain = useExploreStore((s) => s.gpioExplain);
  const setGpioExplain = useExploreStore((s) => s.setGpioExplain);
  const resetView = useExploreStore((s) => s.resetView);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 lg:col-span-2">
        <BoardCarousel />
      </div>
      {/* stage */}
      <motion.div
        variants={panelIn}
        initial="hidden"
        animate="show"
        className="relative h-[58svh] min-h-[360px] overflow-hidden rounded-[28px] bg-[#5d7a92] shadow-[var(--shadow-glass)] ring-1 ring-white/40 lg:sticky lg:top-24 lg:h-[calc(100svh-17rem)] lg:min-h-[480px] lg:self-start"
      >
        <SceneBoundary>
          <ExploreScene />
        </SceneBoundary>
        <PinTooltip board={board} />

        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-3">
          <div aria-live="polite" className="glass pointer-events-auto rounded-full px-4 py-2 text-sm font-semibold text-navy">{board.name}</div>
          <button
            onClick={resetView}
            className="glass pointer-events-auto rounded-full px-4 py-2 text-sm font-semibold text-navy hover:bg-white"
          >
            Reset view
          </button>
        </div>
        <p className="pointer-events-none absolute bottom-3 left-4 hidden text-[13px] font-medium text-white/85 sm:block">
          Hover a pin or part to see what it does. Double-click to zoom in. Drag to turn the board.
        </p>

        <AnimatePresence>
          {gpioExplain && (
            <motion.div
              key="gpio"
              initial={{ opacity: 0, y: 12, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: 8 }}
              transition={spring.panel}
              className="glass absolute left-3 top-16 max-w-[min(22rem,calc(100%-24px))] rounded-3xl p-5"
            >
              <h3 className="font-bold text-navy">What is GPIO?</h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-slate">
                GPIO means general-purpose input/output. These are the pins your code controls. As an output, a pin
                switches ON ({board.logicVoltage}) or OFF (0 V) to light an LED. As an input, it reads a button or sensor.
              </p>
              <p className="mt-2 text-[14.5px] leading-relaxed text-slate">
                The <span className="font-semibold text-[#db2777]">pink</span> pins pulsing now are all GPIO. {board.gpioNote}
              </p>
              <button
                onClick={() => setGpioExplain(false)}
                className="mt-3 text-sm font-semibold text-copper-deep underline-offset-4 hover:underline"
              >
                Stop highlighting
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* side panel */}
      <div className="flex flex-col gap-4">
        <SpecCard board={board} />
        <div className="order-first lg:order-none">
          <LayerToggles onGpio={() => setGpioExplain(!gpioExplain)} gpioOn={gpioExplain} />
        </div>
      </div>
    </div>
  );
}
