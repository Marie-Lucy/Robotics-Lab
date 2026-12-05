"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ModeTabs } from "@/components/ui/ModeTabs";
import { LAB_MODES, useUiStore, type LabMode } from "@/store/useUiStore";
import { ExploreView } from "./explore/ExploreView";
import { BuildView } from "./build/BuildView";
import { WireView } from "./wire/WireView";
import { Studio } from "./studio/Studio";
import { BOARDS } from "@/data/boards";
import { useExploreStore } from "@/store/useExploreStore";
import { useProjectStore } from "@/store/useProjectStore";
import { PROJECTS } from "@/data/projects";

function isMode(v: string | null): v is LabMode {
  return v === "explore" || v === "build" || v === "wire" || v === "projects";
}

export function LabShell() {
  const params = useSearchParams();
  const router = useRouter();
  const mode = useUiStore((s) => s.mode);
  const setMode = useUiStore((s) => s.setMode);
  const boardName = useExploreStore((s) => BOARDS[s.boardId].name);
  const studio = useUiStore((s) => s.studio);
  const setStudio = useUiStore((s) => s.setStudio);

  // The URL (?mode=build) is the source of truth on arrival.
  const fromUrl = params.get("mode");
  useEffect(() => {
    if (isMode(fromUrl)) setMode(fromUrl);
  }, [fromUrl, setMode]);
  // Until the store has caught up, show the URL's mode. Otherwise /lab?mode=projects would
  // first mount the store's default mode (Explore) and start loading its 3D scene for nothing.
  const [pending, setPending] = useState<LabMode | null>(() => (isMode(fromUrl) ? fromUrl : null));
  if (pending && mode === pending) setPending(null);
  const shown = pending ?? mode;

  // ?project=blink opens a guided project
  const projectFromUrl = params.get("project");
  useEffect(() => {
    if (!projectFromUrl || !PROJECTS.some((p) => p.id === projectFromUrl)) return;
    const s = useProjectStore.getState();
    s.hydrate();
    s.setActive(projectFromUrl);
  }, [projectFromUrl]);

  const change = (m: LabMode) => {
    setMode(m);
    router.replace(`/lab?mode=${m}`, { scroll: false });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="glass self-start rounded-full px-3 pt-1.5">
          <ModeTabs tabs={LAB_MODES} value={shown} onChange={change} label="Lab mode" />
        </div>
        <button
          onClick={() => setStudio(true)}
          className="glass flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold text-navy hover:bg-white"
          title="A clean full-screen scene with cinematic shots, for filming"
        >
          <span aria-hidden className="relative grid h-3.5 w-3.5 place-items-center rounded-full ring-2 ring-copper">
            <span className="h-1.5 w-1.5 rounded-full bg-copper" />
          </span>
          Record
        </button>
      </div>

      {studio && <Studio />}

      <AnimatePresence mode="wait">
        {studio ? null : shown === "explore" ? (
          <motion.div key="explore" exit={{ opacity: 0, transition: { duration: 0.15 } }}>
            <h1 className="sr-only">Explore the {boardName}</h1>
            <ExploreView />
          </motion.div>
        ) : shown === "build" ? (
          <motion.div key="build" exit={{ opacity: 0, transition: { duration: 0.15 } }}>
            <h1 className="sr-only">Build the {boardName}</h1>
            <BuildView />
          </motion.div>
        ) : shown === "wire" ? (
          <motion.div key="wire" exit={{ opacity: 0, transition: { duration: 0.15 } }}>
            <h1 className="sr-only">Wire a circuit on a breadboard</h1>
            <WireView />
          </motion.div>
        ) : (
          <motion.div key="projects" exit={{ opacity: 0, transition: { duration: 0.15 } }}>
            <h1 className="sr-only">Guided Arduino projects</h1>
            <WireView projects />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
