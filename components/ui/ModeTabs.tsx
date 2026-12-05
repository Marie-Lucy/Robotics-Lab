"use client";

import { motion } from "motion/react";
import { useId } from "react";
import { spring } from "@/lib/motion";

type Tab<T extends string> = { id: T; label: string };

/**
 * Tabs sitting on a thin underline trace. A copper "current" dot slides
 * along the trace to the selected tab.
 */
export function ModeTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: Tab<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  const layoutId = useId();
  return (
    <div role="tablist" aria-label={label} className="relative inline-flex gap-1 pb-3">
      {/* the trace */}
      <span aria-hidden className="absolute inset-x-2 bottom-[5px] h-px bg-navy/25" />
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            onKeyDown={(e) => {
              if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
              const i = tabs.findIndex((x) => x.id === value);
              const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
              onChange(next.id);
              (e.currentTarget.parentElement?.querySelectorAll("[role=tab]")[tabs.indexOf(next)] as HTMLElement)?.focus();
            }}
            tabIndex={active ? 0 : -1}
            className={`relative rounded-full px-4 py-2 text-[15px] font-semibold transition-colors duration-200 ${
              active ? "text-navy" : "text-navy/60 hover:text-navy"
            }`}
          >
            {t.label}
            {/* via pad under each tab */}
            <span
              aria-hidden
              className="absolute bottom-[-10px] left-1/2 h-[7px] w-[7px] -translate-x-1/2 rounded-full border border-navy/30 bg-lab"
            />
            {active && (
              <motion.span
                layoutId={layoutId}
                aria-hidden
                transition={spring.snappy}
                className="absolute bottom-[-12px] left-1/2 h-[11px] w-[11px] -translate-x-1/2 rounded-full bg-copper shadow-[0_0_0_3px_rgb(196_122_69/0.25),0_0_14px_3px_rgb(230_162_116/0.75)]"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
