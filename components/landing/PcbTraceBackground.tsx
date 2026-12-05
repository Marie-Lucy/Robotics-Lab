"use client";

import { useEffect, useRef } from "react";
import { useUiStore } from "@/store/useUiStore";

/**
 * Faint PCB traces drawn in code, with small pulses of light travelling along
 * them. Very subtle so the 3D boards stay the focus.
 *  - Static when the user prefers reduced motion.
 *  - Paused when the tab is hidden, the canvas is off screen, or the 3D scene is busy.
 *  - Throttled to ~30fps; it is decoration, not content.
 */

type Trace = { pts: [number, number][]; cum: number[]; len: number };
type Pulse = { trace: Trace; d: number; speed: number };

const GRID = 26;
const DIRS: [number, number][] = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildTraces(w: number, h: number): Trace[] {
  const rand = rng(1337 + Math.round(w / 100) * 7 + Math.round(h / 100));
  const count = Math.round((w * h) / 26000);
  const traces: Trace[] = [];
  for (let i = 0; i < count; i++) {
    let x = Math.round((rand() * w) / GRID) * GRID;
    let y = Math.round((rand() * h) / GRID) * GRID;
    // PCB routing: mostly horizontal/vertical runs joined by 45° bends.
    let dir = Math.floor(rand() * 4) * 2;
    const pts: [number, number][] = [[x, y]];
    const segs = 2 + Math.floor(rand() * 4);
    for (let s = 0; s < segs; s++) {
      const steps = (s % 2 === 1 ? 1 + Math.floor(rand() * 2) : 2 + Math.floor(rand() * 7));
      x += DIRS[dir][0] * steps * GRID;
      y += DIRS[dir][1] * steps * GRID;
      pts.push([x, y]);
      // alternate straight -> diagonal -> straight
      dir = (dir + (rand() < 0.5 ? 1 : 7)) % 8;
    }
    const cum = [0];
    for (let p = 1; p < pts.length; p++) {
      cum.push(cum[p - 1] + Math.hypot(pts[p][0] - pts[p - 1][0], pts[p][1] - pts[p - 1][1]));
    }
    traces.push({ pts, cum, len: cum[cum.length - 1] });
  }
  return traces;
}

function pointAt(t: Trace, d: number): [number, number] {
  const dd = Math.max(0, Math.min(t.len, d));
  let i = 1;
  while (i < t.cum.length - 1 && t.cum[i] < dd) i++;
  const seg = t.cum[i] - t.cum[i - 1] || 1;
  const k = (dd - t.cum[i - 1]) / seg;
  const a = t.pts[i - 1];
  const b = t.pts[i];
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}

export function PcbTraceBackground({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = 0;
    let h = 0;
    let traces: Trace[] = [];
    let staticLayer: HTMLCanvasElement | null = null;
    let pulses: Pulse[] = [];
    let raf = 0;
    let last = 0;
    let visible = true;
    const rand = rng(42);

    const drawStatic = () => {
      staticLayer = document.createElement("canvas");
      staticLayer.width = w * dpr;
      staticLayer.height = h * dpr;
      const s = staticLayer.getContext("2d")!;
      s.scale(dpr, dpr);
      s.lineCap = "round";
      s.lineJoin = "round";
      for (const t of traces) {
        s.strokeStyle = "rgba(255,255,255,0.09)";
        s.lineWidth = 1.5;
        s.beginPath();
        t.pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
        s.stroke();
        // vias at both ends
        for (const [x, y] of [t.pts[0], t.pts[t.pts.length - 1]]) {
          s.beginPath();
          s.arc(x, y, 3.2, 0, Math.PI * 2);
          s.strokeStyle = "rgba(255,255,255,0.14)";
          s.lineWidth = 1.4;
          s.stroke();
        }
      }
    };

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      w = Math.max(1, Math.round(r.width));
      h = Math.max(1, Math.round(r.height));
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      traces = buildTraces(w, h).filter((t) => t.len > GRID * 3);
      pulses = [];
      drawStatic();
      paint(0);
    };

    const spawn = () => {
      if (!traces.length) return;
      const trace = traces[Math.floor(rand() * traces.length)];
      pulses.push({ trace, d: 0, speed: 70 + rand() * 60 });
    };

    const paint = (dt: number) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (staticLayer) ctx.drawImage(staticLayer, 0, 0);
      if (reduce) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (pulses.length < 7 && rand() < dt * 1.6) spawn();
      const tail = 46;
      for (const p of pulses) {
        p.d += p.speed * dt;
        const steps = 10;
        for (let i = 0; i < steps; i++) {
          const d0 = p.d - (tail * i) / steps;
          if (d0 < 0 || d0 > p.trace.len) continue;
          const [x, y] = pointAt(p.trace, d0);
          const a = (1 - i / steps) * 0.55;
          ctx.beginPath();
          ctx.arc(x, y, 1.9 - i * 0.1, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(243,227,214,${a})`;
          ctx.fill();
        }
        if (p.d <= p.trace.len) {
          const [hx, hy] = pointAt(p.trace, p.d);
          const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, 9);
          g.addColorStop(0, "rgba(246,201,165,0.55)");
          g.addColorStop(1, "rgba(246,201,165,0)");
          ctx.fillStyle = g;
          ctx.fillRect(hx - 9, hy - 9, 18, 18);
        }
      }
      pulses = pulses.filter((p) => p.d - tail < p.trace.len);
    };

    const loop = (now: number) => {
      raf = 0;
      const busy = useUiStore.getState().sceneBusy;
      if (!visible || document.hidden || busy) return; // resumed by observers below
      if (now - last >= 33) {
        const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
        last = now;
        paint(dt);
      }
      raf = requestAnimationFrame(loop);
    };

    const start = () => {
      if (reduce || raf) return;
      last = 0;
      raf = requestAnimationFrame(loop);
    };

    resize();
    start();

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) start();
    });
    io.observe(canvas);
    const onVis = () => !document.hidden && start();
    document.addEventListener("visibilitychange", onVis);
    const unsub = useUiStore.subscribe((s, prev) => {
      if (prev.sceneBusy && !s.sceneBusy) start();
    });

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      unsub();
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className={`pointer-events-none h-full w-full ${className}`}
      style={{ maskImage: "linear-gradient(to bottom, black 65%, transparent)", WebkitMaskImage: "linear-gradient(to bottom, black 65%, transparent)" }}
    />
  );
}
