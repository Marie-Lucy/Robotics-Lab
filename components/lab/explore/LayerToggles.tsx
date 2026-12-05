"use client";

import { motion } from "motion/react";
import { PIN_LAYERS, useExploreStore, type LayerKey } from "@/store/useExploreStore";
import { panelIn, spring } from "@/lib/motion";
import { CopperButton } from "@/components/ui/CopperButton";

function Toggle({ k, label, swatch }: { k: LayerKey; label: string; swatch?: string }) {
  const on = useExploreStore((s) => s.layers[k]);
  const toggle = useExploreStore((s) => s.toggleLayer);
  return (
    <button
      role="switch"
      aria-checked={on}
      onClick={() => toggle(k)}
      className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-[14.5px] font-semibold text-navy hover:bg-white/70"
    >
      {swatch ? (
        <span className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white" style={{ background: swatch }} />
      ) : (
        <span className="h-3.5 w-3.5 shrink-0 rounded-[4px] border-2 border-navy/40" />
      )}
      <span className="flex-1">{label}</span>
      {/* switch */}
      <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors duration-200 ${on ? "bg-copper" : "bg-navy/15"}`}>
        <motion.span
          layout
          transition={spring.snappy}
          className="absolute top-1 h-4 w-4 rounded-full bg-white shadow"
          style={{ left: on ? 20 : 4 }}
        />
      </span>
    </button>
  );
}

export function LayerToggles({ onGpio, gpioOn }: { onGpio: () => void; gpioOn: boolean }) {
  return (
    <motion.section variants={panelIn} initial="hidden" animate="show" className="glass rounded-[28px] p-4">
      <h2 className="px-3 pb-1 pt-1 text-sm font-bold text-navy">Show on the board</h2>
      <Toggle k="silkscreen" label="Silkscreen" />
      <Toggle k="labels" label="Pin labels" />
      <div className="mx-3 my-2 h-px bg-line" />
      {PIN_LAYERS.map((l) => (
        <Toggle key={l.key} k={l.key} label={l.label} swatch={l.color} />
      ))}
      <div className="px-3 pb-2 pt-3">
        <CopperButton onClick={onGpio} variant={gpioOn ? "glass" : "primary"} className="w-full">
          {gpioOn ? "Stop GPIO highlight" : "What is GPIO?"}
        </CopperButton>
      </div>
    </motion.section>
  );
}
