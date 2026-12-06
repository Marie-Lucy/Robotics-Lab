"use client";

import dynamic from "next/dynamic";
import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { SceneBoundary } from "@/components/three/SceneBoundary";

const HeroScene = dynamic(() => import("./HeroScene"), { ssr: false });

/**
 * Hosts the landing 3D scene. The WebGL canvas loads after the page is idle
 * (so the headline paints first), and stops rendering when scrolled away.
 */
export function HeroStage() {
  const wrap = useRef<HTMLDivElement>(null);
  const [mount, setMount] = useState(false);
  const [active, setActive] = useState(true);
  const [ready, setReady] = useState(false);
  const reduce = useReducedMotion() ?? false;

  useEffect(() => {
    const go = () => setMount(true);
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(go, { timeout: 1200 });
      return () => window.cancelIdleCallback?.(id);
    }
    const t = setTimeout(go, 300);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { rootMargin: "100px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={wrap} className="relative h-full w-full" aria-label="A Raspberry Pi 4 and an Arduino Uno slowly turning on a pedestal" role="img">
      {/* soft floor glow shown while the scene loads */}
      <div
        aria-hidden
        className="absolute inset-x-[12%] bottom-[18%] h-[22%] rounded-[50%] bg-white/25 blur-2xl transition-opacity duration-500"
        style={{ opacity: ready ? 0 : 1 }}
      />
      <div className="absolute inset-0 transition-opacity duration-700" style={{ opacity: ready ? 1 : 0 }}>
        {/* decoration only: without WebGL the placeholder simply stays */}
        <SceneBoundary fallback={null}>
          {mount && <HeroScene active={active} reduceMotion={reduce} onReady={() => setReady(true)} />}
        </SceneBoundary>
      </div>
    </div>
  );
}
