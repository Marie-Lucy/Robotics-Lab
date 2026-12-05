"use client";

import { motion } from "motion/react";
import { spring } from "@/lib/motion";

/**
 * Progress bar that fills like current flowing through a trace, with a soft
 * glow at the leading edge. Used by soldering and guided projects.
 */
export function TraceProgress({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <div className="w-full">
      <div className="mb-2 flex items-baseline justify-between text-sm">
        <span className="font-semibold text-navy">{label}</span>
        <span className="font-mono text-[13px] text-slate tabular-nums">
          {value}/{max}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        className="relative h-2.5 rounded-full bg-navy/10 ring-1 ring-inset ring-navy/10"
      >
        <motion.div
          className="current-flow absolute inset-y-0 left-0 rounded-full"
          initial={false}
          animate={{ width: `${pct * 100}%` }}
          transition={spring.fill}
        >
          {pct > 0 && pct < 1 && (
            <span
              aria-hidden
              className="absolute -right-1 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-[#f6c9a5] shadow-[0_0_12px_4px_rgb(230_162_116/0.8)]"
            />
          )}
        </motion.div>
      </div>
    </div>
  );
}
