"use client";

import { motion } from "motion/react";

/**
 * A step row. When done, the checkmark draws itself in and a tiny LED next
 * to it switches on.
 */
export function StepCheck({ done, children }: { done: boolean; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span
        className={`relative grid h-6 w-6 shrink-0 place-items-center rounded-full border transition-colors duration-200 ${
          done ? "border-copper bg-copper-light" : "border-navy/25 bg-white/60"
        }`}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
          <motion.path
            d="M5 12.5l4.2 4.2L19 7"
            fill="none"
            stroke="#0A1D37"
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={false}
            animate={{ pathLength: done ? 1 : 0, opacity: done ? 1 : 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>
      </span>
      <span className={`text-[15px] ${done ? "text-navy" : "text-navy/70"}`}>{children}</span>
      {/* the indicator LED */}
      <motion.span
        aria-hidden
        className="ml-auto h-2 w-2 shrink-0 rounded-full"
        initial={false}
        animate={
          done
            ? { backgroundColor: "#F59E42", boxShadow: "0 0 8px 3px rgba(245,158,66,0.75)" }
            : { backgroundColor: "#94A3B8", boxShadow: "0 0 0px 0px rgba(245,158,66,0)" }
        }
        transition={{ duration: 0.2, delay: done ? 0.22 : 0 }}
      />
      <span className="sr-only">{done ? "Done" : "Not done yet"}</span>
    </div>
  );
}
