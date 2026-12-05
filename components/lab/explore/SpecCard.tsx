"use client";

import { motion } from "motion/react";
import type { BoardSpec } from "@/data/types";
import { panelIn } from "@/lib/motion";

export function SpecCard({ board }: { board: BoardSpec }) {
  return (
    <motion.section variants={panelIn} initial="hidden" animate="show" className="glass rounded-[28px] p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold tracking-[-0.02em] text-navy">{board.name}</h2>
        <span className="shrink-0 rounded-full bg-copper-light px-3 py-1 text-xs font-semibold text-copper-deep">
          {board.kind}
        </span>
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
        {board.counts.map((c) => (
          <div key={c.label} className="rounded-2xl bg-white/70 px-2 py-3 ring-1 ring-line">
            <dd className="text-2xl font-extrabold tabular-nums text-navy">{c.value}</dd>
            <dt className="mt-0.5 text-xs font-medium text-slate">{c.label}</dt>
          </div>
        ))}
      </dl>

      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[14px]">
        <dt className="text-slate">Chip</dt>
        <dd className="font-semibold text-navy">{board.chip}</dd>
        <dt className="text-slate">Clock</dt>
        <dd className="font-semibold text-navy">{board.clock}</dd>
        <dt className="text-slate">Logic voltage</dt>
        <dd className="font-semibold text-navy">{board.logicVoltage}</dd>
        {board.memory.map((m) => (
          <div key={m.label} className="contents">
            <dt className="text-slate">{m.label}</dt>
            <dd className="font-semibold text-navy">{m.value}</dd>
          </div>
        ))}
      </dl>

      <h3 className="mt-5 text-sm font-bold text-navy">Good for</h3>
      <p className="mt-1 text-[14px] leading-relaxed text-slate">{board.goodFor}</p>
      <h3 className="mt-4 text-sm font-bold text-navy">What kind of board is this?</h3>
      <p className="mt-1 text-[14px] leading-relaxed text-slate">{board.explainer}</p>
    </motion.section>
  );
}
