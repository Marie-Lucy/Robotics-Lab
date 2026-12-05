"use client";

import { useState } from "react";
import { CopperButton } from "@/components/ui/CopperButton";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { ModeTabs } from "@/components/ui/ModeTabs";
import { StepCheck } from "@/components/ui/StepCheck";
import { TraceProgress } from "@/components/ui/TraceProgress";
import { LAB_MODES, type LabMode } from "@/store/useUiStore";

const STEPS = ["Place the LED", "Add a 220 Ω resistor", "Wire D13 to the resistor", "Wire the LED to GND"];
const JOINTS = 32;

/** Live demo of the UI motion system, for checking it by hand. */
export function StyleguideDemo() {
  const [mode, setMode] = useState<LabMode>("explore");
  const [joints, setJoints] = useState(18);
  const [done, setDone] = useState(2);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-4xl font-extrabold tracking-[-0.035em] text-white">Motion system</h1>

      <GlassPanel className="p-7">
        <h2 className="mb-4 text-lg font-bold text-navy">Buttons</h2>
        <p className="mb-5 text-sm text-slate">Hover to trace the border. Press for a spark.</p>
        <div className="flex flex-wrap gap-3">
          <CopperButton>Primary</CopperButton>
          <CopperButton variant="glass">Secondary</CopperButton>
          <CopperButton disabled>Disabled</CopperButton>
        </div>
      </GlassPanel>

      <GlassPanel className="p-7">
        <h2 className="mb-4 text-lg font-bold text-navy">Mode tabs</h2>
        <ModeTabs tabs={LAB_MODES} value={mode} onChange={setMode} label="Demo mode" />
      </GlassPanel>

      <GlassPanel className="p-7">
        <h2 className="mb-4 text-lg font-bold text-navy">Progress</h2>
        <TraceProgress value={joints} max={JOINTS} label="Joints soldered" />
        <div className="mt-5 flex gap-3">
          <CopperButton variant="glass" onClick={() => setJoints((j) => Math.max(0, j - 4))}>
            Remove 4
          </CopperButton>
          <CopperButton onClick={() => setJoints((j) => Math.min(JOINTS, j + 4))}>Solder 4 more</CopperButton>
        </div>
      </GlassPanel>

      <GlassPanel className="p-7">
        <h2 className="mb-4 text-lg font-bold text-navy">Steps</h2>
        <div className="flex flex-col gap-3">
          {STEPS.map((s, i) => (
            <StepCheck key={s} done={i < done}>
              {s}
            </StepCheck>
          ))}
        </div>
        <div className="mt-5 flex gap-3">
          <CopperButton variant="glass" onClick={() => setDone(0)}>
            Reset
          </CopperButton>
          <CopperButton onClick={() => setDone((d) => Math.min(STEPS.length, d + 1))}>Finish next step</CopperButton>
        </div>
      </GlassPanel>
    </div>
  );
}
