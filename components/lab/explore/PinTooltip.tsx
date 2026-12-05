"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef } from "react";
import type { BoardSpec } from "@/data/types";
import { LAYER_PRIORITY, PIN_LAYERS, useExploreStore } from "@/store/useExploreStore";

const COLOR: Record<string, string> = Object.fromEntries(PIN_LAYERS.map((l) => [l.key, l.color]));

/**
 * Plain-English tooltip for the hovered (or tapped) pin or part.
 * Follows the pointer via direct style updates, so moving the mouse never
 * re-renders React. A tapped item docks to the bottom of the stage instead.
 */
export function PinTooltip({ board }: { board: BoardSpec }) {
  const hover = useExploreStore((s) => s.hover);
  const selected = useExploreStore((s) => s.selected);
  const item = hover ?? selected;
  const docked = !hover && !!selected;
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const move = (e: PointerEvent) => {
      const el = ref.current;
      if (!el || e.pointerType === "touch") return;
      const r = parent.getBoundingClientRect();
      const x = Math.min(e.clientX - r.left + 16, r.width - el.offsetWidth - 8);
      const y = Math.min(e.clientY - r.top + 18, r.height - el.offsetHeight - 8);
      el.style.transform = `translate(${Math.max(8, x)}px, ${Math.max(8, y)}px)`;
    };
    parent.addEventListener("pointermove", move);
    return () => parent.removeEventListener("pointermove", move);
  }, []);

  let title = "";
  let body = "";
  let roles: string[] = [];
  let dot: string | null = null;
  if (item?.kind === "pin") {
    const p = board.pins.find((x) => x.id === item.id);
    if (p) {
      title = p.name;
      body = p.tip;
      roles = p.roles ?? [];
      const g = LAYER_PRIORITY.find((k) => p.groups.includes(k));
      dot = g ? COLOR[g] : "#94A3B8";
    }
  } else if (item?.kind === "part") {
    const p = board.parts.find((x) => x.id === item.id);
    if (p) {
      title = p.name;
      body = p.tip;
    }
  }

  return (
    <div
      ref={ref}
      className={
        docked
          ? "pointer-events-none absolute inset-x-3 bottom-3 z-10 sm:left-auto sm:w-[22rem]"
          : "pointer-events-none absolute left-0 top-0 z-10 w-[19rem] max-w-[calc(100%-16px)] [@media(pointer:coarse)]:hidden"
      }
      style={docked ? { transform: "none" } : undefined}
    >
      <AnimatePresence>
        {title && (
          <motion.div
            key={item?.id}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.08 } }}
            transition={{ duration: 0.14 }}
            className="glass rounded-2xl p-4"
            role="tooltip"
          >
            <div className="flex items-center gap-2">
              {dot && <span className="h-3 w-3 rounded-full ring-2 ring-white" style={{ background: dot }} />}
              <p className="font-bold text-navy">{title}</p>
            </div>
            {roles.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {roles.map((r) => (
                  <span key={r} className="rounded-full bg-copper-light px-2 py-0.5 text-[12px] font-semibold text-copper-deep">
                    {r}
                  </span>
                ))}
              </div>
            )}
            <p className="mt-2 text-[14px] leading-relaxed text-slate">{body}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
