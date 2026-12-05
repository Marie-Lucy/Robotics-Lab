"use client";

import { motion, useAnimationControls } from "motion/react";
import { useEffect, useRef } from "react";
import type { BuildStep } from "@/data/build";
import { useBuildStore } from "@/store/useBuildStore";
import { spring } from "@/lib/motion";
import { bridge } from "./bridge";

/** A tiny line drawing for each kind of part (drawn in code, no images). */
export function PartIcon({ id }: { id: string }) {
  const k = id.toLowerCase();
  let d: React.ReactNode;
  if (/(mcu|soc|usb-serial|usb-ctrl|eth-phy|pmic|ram|flash$)/.test(k))
    d = (
      <>
        <rect x="7" y="7" width="10" height="10" rx="1.5" />
        {[9, 12, 15].map((v) => (
          <g key={v}>
            <path d={`M${v} 4v3M${v} 17v3M4 ${v}h3M17 ${v}h3`} />
          </g>
        ))}
      </>
    );
  else if (/(crystal|resonator)/.test(k)) d = <><rect x="4" y="8" width="16" height="8" rx="4" /><path d="M8 16v4M16 16v4" /></>;
  else if (/(reg|power)/.test(k)) d = <><rect x="5" y="9" width="14" height="9" rx="1" /><rect x="8" y="4" width="8" height="5" /><path d="M8 18v3M12 18v3M16 18v3" /></>;
  else if (/caps/.test(k)) d = <><circle cx="9" cy="12" r="5" /><circle cx="17" cy="13" r="3.5" /></>;
  else if (/(reset|rst|boot|en$|button|bootsel|flash)/.test(k)) d = <><rect x="5" y="5" width="14" height="14" rx="2" /><circle cx="12" cy="12" r="3.5" /></>;
  else if (/(led|matrix|mic)/.test(k)) d = <><path d="M8 14a4 4 0 1 1 8 0v4H8z" /><path d="M10 18v3M14 18v3M5 6l2 2M19 6l-2 2M12 3v3" /></>;
  else if (/(header|icsp|gpio|poe)/.test(k)) d = <><rect x="3" y="9" width="18" height="6" rx="1" />{[6, 10, 14, 18].map((x) => <path key={x} d={`M${x} 9V4`} />)}</>;
  else if (/(module|wifi)/.test(k)) d = <><rect x="4" y="5" width="16" height="14" rx="1.5" /><path d="M7 15h10M7 12h6" /></>;
  else if (/(ffc)/.test(k)) d = <><rect x="3" y="9" width="18" height="6" rx="1" /><path d="M6 12h12" /></>;
  else d = <><rect x="4" y="7" width="16" height="10" rx="2" /><rect x="7" y="10" width="10" height="4" rx="1" /></>;
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0 text-navy" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {d}
    </svg>
  );
}

const DRAG_START_PX = 6;

/**
 * One draggable part. Drag it onto the board (mouse or touch); tap it and
 * then tap the board; or press Enter to have it placed for you (keyboard).
 */
function TrayCard({
  step,
  armed,
  onArm,
  onDragChange,
  tryPlace,
  autoPlace,
}: {
  step: BuildStep;
  armed: boolean;
  onArm: (id: string | null) => void;
  onDragChange: (s: { step: string; x: number; y: number } | null) => void;
  tryPlace: (step: string, clientX: number, clientY: number) => void;
  autoPlace: (step: string) => void;
}) {
  const shake = useAnimationControls();
  const miss = useBuildStore((s) => s.miss);
  const missTick = useBuildStore((s) => s.missTick);
  const st = useRef<{ x: number; y: number; dragging: boolean; id: number } | null>(null);

  useEffect(() => {
    if (miss?.step === step.id && missTick) void shake.start({ x: [0, -9, 8, -6, 4, 0], transition: { duration: 0.4 } });
  }, [miss, missTick, step.id, shake]);

  return (
    <motion.button
      layout
      animate={shake}
      transition={spring.snappy}
      data-step={step.id}
      aria-pressed={armed}
      aria-label={`${step.name}. Drag onto the board, or press Enter to place it.`}
      className={`flex shrink-0 cursor-grab touch-pan-x select-none items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left ring-1 transition-colors active:cursor-grabbing lg:w-full ${
        armed ? "bg-copper-light ring-copper" : "bg-white/75 ring-line hover:bg-white"
      }`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        st.current = { x: e.clientX, y: e.clientY, dragging: false, id: e.pointerId };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const s = st.current;
        if (!s || s.id !== e.pointerId) return;
        if (!s.dragging && Math.hypot(e.clientX - s.x, e.clientY - s.y) > DRAG_START_PX) {
          s.dragging = true;
          onArm(null);
        }
        if (s.dragging) {
          bridge.drag = { step: step.id, clientX: e.clientX, clientY: e.clientY };
          onDragChange({ step: step.id, x: e.clientX, y: e.clientY });
        }
      }}
      onPointerUp={(e) => {
        const s = st.current;
        st.current = null;
        if (!s) return;
        if (s.dragging) {
          bridge.drag = null;
          onDragChange(null);
          tryPlace(step.id, e.clientX, e.clientY);
        } else onArm(armed ? null : step.id);
      }}
      onPointerCancel={() => {
        st.current = null;
        bridge.drag = null;
        onDragChange(null);
      }}
      onClick={(e) => {
        // keyboard activation only (pointer taps are handled above)
        if (e.detail === 0) autoPlace(step.id);
      }}
    >
      <PartIcon id={step.id} />
      <span className="whitespace-nowrap text-[14px] font-semibold text-navy lg:whitespace-normal">{step.name}</span>
    </motion.button>
  );
}

export function PartsTray(props: {
  steps: BuildStep[];
  armed: string | null;
  onArm: (id: string | null) => void;
  onDragChange: (s: { step: string; x: number; y: number } | null) => void;
  tryPlace: (step: string, clientX: number, clientY: number) => void;
  autoPlace: (step: string) => void;
}) {
  const { steps, ...rest } = props;
  return (
    <div role="list" aria-label="Parts tray" className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:mx-0 lg:grid lg:grid-cols-1 lg:overflow-visible lg:px-0">
      {steps.map((s) => (
        <div role="listitem" key={s.id} className="shrink-0">
          <TrayCard step={s} {...rest} armed={rest.armed === s.id} />
        </div>
      ))}
    </div>
  );
}
