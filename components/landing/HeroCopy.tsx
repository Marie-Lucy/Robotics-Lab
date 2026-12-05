"use client";

import { motion } from "motion/react";
import { CopperButton } from "@/components/ui/CopperButton";
import { panelIn } from "@/lib/motion";

export function HeroCopy() {
  return (
    <motion.div
      variants={panelIn}
      initial="hidden"
      animate="show"
      className="glass relative z-10 rounded-[32px] p-7 sm:p-9"
    >
      <h1 className="text-[2.6rem] font-extrabold leading-[1.02] tracking-[-0.035em] text-navy sm:text-[3.25rem]">
        A robotics lab in your browser tab
      </h1>
      <p className="mt-5 max-w-[34ch] text-[17px] leading-relaxed text-slate">
        See what a microcontroller is, what its pins do, and how real circuits are wired. Inspect real boards,
        solder one together, and build projects. No kit needed.
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <CopperButton href="/lab?mode=explore">Explore</CopperButton>
        <CopperButton href="/lab?mode=build" variant="glass">
          Build
        </CopperButton>
        <CopperButton href="/lab?mode=wire" variant="glass">
          Wire
        </CopperButton>
      </div>
      <p className="mt-6 text-sm text-slate">Free, and nothing to install.</p>
    </motion.div>
  );
}
