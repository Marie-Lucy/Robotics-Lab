"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { BoardSpec, Pin, PinGroup } from "@/data/types";
import { MM } from "@/models/shared/units";
import { makeCanvas, toTexture, SILK_FONT } from "@/models/shared/canvas";
import { LAYER_PRIORITY, PIN_LAYERS, useExploreStore } from "@/store/useExploreStore";

const COLOR: Record<string, string> = Object.fromEntries(PIN_LAYERS.map((l) => [l.key, l.color]));
const OTHER = "#94A3B8";

function primaryGroup(groups: PinGroup[], allowed?: Set<PinGroup>): PinGroup | null {
  for (const g of LAYER_PRIORITY) if (groups.includes(g) && (!allowed || allowed.has(g))) return g;
  return null;
}

type Hit = { w: number; d: number };

/** Marker radius and hit box for each pin, from its pad or its spacing. */
function pinSizes(pins: Pin[], hit: Hit) {
  return pins.map((p) => {
    if (p.pad) {
      const r = Math.min(1.8, Math.max(0.4, Math.min(p.pad.w, p.pad.d) * 0.42));
      return { r, hw: Math.max(1.2, p.pad.w), hd: Math.max(1.2, p.pad.d), reach: p.pad.d / 2 };
    }
    let nd = Infinity;
    for (const q of pins) if (q !== p) nd = Math.min(nd, Math.hypot(q.x - p.x, q.y - p.y));
    const r = Math.min(0.95, 0.4 * nd);
    return { r, hw: hit.w, hd: hit.d, reach: r };
  });
}

/**
 * Interactive pins for one board, in board-local mm space (top face y = 0).
 *  - invisible instanced hit boxes for hover / tap / double-click
 *  - instanced markers coloured by the active layers, with a light halo so
 *    black ground markers still read on black headers
 *  - optional code-drawn label strips beside each row or column of pins
 */
export function PinLayer({
  board,
  top,
  hit,
  onFocus,
}: {
  board: BoardSpec;
  /** Height of the pin tops (or pads) above the board, mm. */
  top: number;
  /** Hit box for a 0.1" pin, mm. Pins with a pad use the pad instead. */
  hit: Hit;
  onFocus: (p: THREE.Vector3) => void;
}) {
  const pins = board.pins;
  const hitRef = useRef<THREE.InstancedMesh>(null);
  const markRef = useRef<THREE.InstancedMesh>(null);
  const haloRef = useRef<THREE.InstancedMesh>(null);
  const n = pins.length;
  const sizes = useMemo(() => pinSizes(pins, hit), [pins, hit]);

  const layers = useExploreStore((s) => s.layers);
  const hover = useExploreStore((s) => s.hover);
  const selected = useExploreStore((s) => s.selected);
  const gpioExplain = useExploreStore((s) => s.gpioExplain);
  const setHover = useExploreStore((s) => s.setHover);
  const setSelected = useExploreStore((s) => s.setSelected);

  // unit geometries, scaled per instance
  const geos = useMemo(
    () => ({
      hit: new THREE.BoxGeometry(MM, MM, MM).translate(0, MM / 2, 0),
      mark: new THREE.CylinderGeometry(MM, MM, 0.5 * MM, 24),
      halo: new THREE.RingGeometry(1.05 * MM, 1.45 * MM, 32).rotateX(-Math.PI / 2),
    }),
    [],
  );
  const mats = useMemo(
    () => ({
      hit: new THREE.MeshBasicMaterial({ visible: false }),
      mark: new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.1 }),
      halo: new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.85, depthWrite: false }),
    }),
    [],
  );

  // place hit boxes once per board
  useLayoutEffect(() => {
    const m = hitRef.current;
    if (!m) return;
    const mat = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    pins.forEach((p, i) => {
      const z = sizes[i];
      mat.compose(new THREE.Vector3(p.x * MM, 0, -p.y * MM), q, new THREE.Vector3(z.hw, top + 1, z.hd));
      m.setMatrixAt(i, mat);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
    m.computeBoundingBox();
  }, [pins, sizes, top]);

  // per-pin visual state, recomputed when layers / hover change
  const state = useMemo(() => {
    const active = new Set<PinGroup>(
      (Object.keys(layers) as (keyof typeof layers)[]).filter((k) => layers[k] && k !== "silkscreen" && k !== "labels") as PinGroup[],
    );
    const focusId = (selected?.kind === "pin" && selected.id) || (hover?.kind === "pin" && hover.id) || null;
    return pins.map((p) => {
      const inLayer = primaryGroup(p.groups, active);
      const isFocus = p.id === focusId;
      const gpio = gpioExplain && p.groups.includes("gpio");
      const g = gpio ? "gpio" : inLayer ?? (isFocus ? primaryGroup(p.groups) : null);
      return {
        visible: Boolean(inLayer || isFocus || gpio),
        color: g ? COLOR[g] : OTHER,
        focus: isFocus,
        pulse: gpio,
      };
    });
  }, [pins, layers, hover, selected, gpioExplain]);

  const tmp = useMemo(
    () => ({ m: new THREE.Matrix4(), c: new THREE.Color(), w: new THREE.Color("#ffffff"), q: new THREE.Quaternion(), s: new THREE.Vector3(), v: new THREE.Vector3() }),
    [],
  );

  const write = (t: number) => {
    const mk = markRef.current;
    const hl = haloRef.current;
    if (!mk || !hl) return;
    pins.forEach((p, i) => {
      const st = state[i];
      const pulse = st.pulse ? 0.5 + 0.5 * Math.sin(t * 4 - p.x * 0.25) : 0;
      const k = st.visible ? (st.focus ? 1.3 : 1) * (1 + pulse * 0.25) : 0;
      const r = sizes[i].r;
      tmp.s.set(k * r, k, k * r);
      tmp.v.set(p.x * MM, (top + 0.35) * MM, -p.y * MM);
      tmp.m.compose(tmp.v, tmp.q, tmp.s);
      mk.setMatrixAt(i, tmp.m);
      tmp.v.y = (top + 0.03) * MM;
      tmp.m.compose(tmp.v, tmp.q, tmp.s);
      hl.setMatrixAt(i, tmp.m);
      tmp.c.set(st.color).lerp(tmp.w, pulse * 0.45);
      mk.setColorAt(i, tmp.c);
      hl.setColorAt(i, tmp.c.set(st.focus ? "#C47A45" : "#ffffff"));
    });
    mk.instanceMatrix.needsUpdate = true;
    hl.instanceMatrix.needsUpdate = true;
    if (mk.instanceColor) mk.instanceColor.needsUpdate = true;
    if (hl.instanceColor) hl.instanceColor.needsUpdate = true;
  };

  useLayoutEffect(() => {
    write(0);
    markRef.current?.computeBoundingSphere();
    haloRef.current?.computeBoundingSphere();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const anyPulse = state.some((s) => s.pulse);
  useFrame(({ clock }) => {
    if (anyPulse) write(clock.elapsedTime);
  });

  return (
    <group>
      <instancedMesh
        ref={hitRef}
        args={[geos.hit, mats.hit, n]}
        onPointerOver={(e) => {
          e.stopPropagation();
          if (e.instanceId != null) setHover({ kind: "pin", id: pins[e.instanceId].id });
        }}
        onPointerMove={(e) => {
          e.stopPropagation();
          if (e.instanceId == null) return;
          const id = pins[e.instanceId].id;
          if (useExploreStore.getState().hover?.id !== id) setHover({ kind: "pin", id });
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHover(null);
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (e.instanceId != null) setSelected({ kind: "pin", id: pins[e.instanceId].id });
        }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onFocus(e.point.clone());
        }}
      />
      <instancedMesh ref={haloRef} args={[geos.halo, mats.halo, n]} frustumCulled={false} renderOrder={10} />
      <instancedMesh ref={markRef} args={[geos.mark, mats.mark, n]} frustumCulled={false} />
      {layers.labels && <PinLabels board={board} sizes={sizes} top={top} />}
    </group>
  );
}

/* ------------------------------------------------------------------ */

const LS = 40; // px per mm for label textures
const LABEL_LEN = 8; // mm, how far a strip reaches out from its pins

type Line = { axis: "row" | "col"; at: number; pins: { p: Pin; reach: number }[] };

/** Split the pins into straight rows (same y) and columns (same x). */
function pinLines(pins: Pin[], sizes: { reach: number }[]): Line[] {
  const key = (v: number) => Math.round(v * 100) / 100;
  const items = pins.map((p, i) => ({ p, reach: sizes[i].reach }));
  const byY = new Map<number, typeof items>();
  for (const it of items) byY.set(key(it.p.y), [...(byY.get(key(it.p.y)) ?? []), it]);
  const lines: Line[] = [];
  const left: typeof items = [];
  for (const [y, row] of byY) {
    if (row.length >= 3) lines.push({ axis: "row", at: y, pins: row });
    else left.push(...row);
  }
  const byX = new Map<number, typeof items>();
  for (const it of left) byX.set(key(it.p.x), [...(byX.get(key(it.p.x)) ?? []), it]);
  for (const [x, col] of byX) {
    if (col.length >= 2) lines.push({ axis: "col", at: x, pins: col });
    else lines.push({ axis: "row", at: key(col[0].p.y), pins: col });
  }
  return lines;
}

const along = (l: Line, p: Pin) => (l.axis === "row" ? p.x : p.y);

/**
 * One flat strip of labels per row or column of pins, floating beside it so
 * it never hides the pins. A line with a close parallel neighbour (a double
 * header) puts its labels on the side away from it; a lone line puts them on
 * the side away from the board centre.
 */
function PinLabels({ board, sizes, top }: { board: BoardSpec; sizes: { reach: number }[]; top: number }) {
  const strips = useMemo(() => {
    const lines = pinLines(board.pins, sizes);
    return lines.map((l) => {
      const span = l.pins.map(({ p }) => along(l, p));
      const lo = Math.min(...span);
      const hi = Math.max(...span);
      const sorted = [...span].sort((a, b) => a - b);
      let pitch = 2.54;
      for (let i = 1; i < sorted.length; i++) if (sorted[i] - sorted[i - 1] > 0.01) pitch = Math.min(pitch, sorted[i] - sorted[i - 1]);
      const neighbour = lines.find(
        (o) =>
          o !== l &&
          o.axis === l.axis &&
          Math.abs(o.at - l.at) <= 4.5 &&
          o.pins.some(({ p }) => along(o, p) >= lo - 1 && along(o, p) <= hi + 1),
      );
      const centre = l.axis === "row" ? board.size.h / 2 : board.size.w / 2;
      const dir = neighbour ? Math.sign(l.at - neighbour.at) : l.at >= centre ? 1 : -1;
      const reach = Math.max(...l.pins.map((x) => x.reach));

      const len = hi - lo + Math.max(pitch, 2.2);
      const thick = Math.min(2.1, 0.85 * pitch);
      const { c, ctx } = l.axis === "row" ? makeCanvas(len * LS, LABEL_LEN * LS) : makeCanvas(LABEL_LEN * LS, len * LS);
      const start = (lo + hi) / 2 - len / 2;
      for (const { p } of l.pins) {
        const g = primaryGroup(p.groups);
        ctx.save();
        if (l.axis === "row") {
          ctx.translate((p.x - start) * LS, c.height / 2);
          ctx.rotate(-Math.PI / 2);
        } else {
          ctx.translate(c.width / 2, (start + len - p.y) * LS);
        }
        const w = LABEL_LEN * LS * 0.92;
        const h = thick * LS;
        ctx.fillStyle = g ? COLOR[g] : OTHER;
        ctx.beginPath();
        ctx.roundRect(-w / 2, -h / 2, w, h, h / 2);
        ctx.fill();
        ctx.fillStyle = g === "ground" || g === "power" || g === "comm" ? "#ffffff" : "#0A1D37";
        ctx.font = `700 ${thick * 0.64 * LS}px ${SILK_FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(p.name, 0, 0, w * 0.9);
        ctx.restore();
      }
      const tex = toTexture(c);
      const off = l.at + dir * (reach + 0.6 + LABEL_LEN / 2);
      const mid = (lo + hi) / 2;
      return l.axis === "row"
        ? { tex, w: len, d: LABEL_LEN, cx: mid, cy: off }
        : { tex, w: LABEL_LEN, d: len, cx: off, cy: mid };
    });
  }, [board, sizes]);

  useEffect(() => () => strips.forEach((s) => s.tex.dispose()), [strips]);

  return (
    <group>
      {strips.map((s, i) => (
        <mesh key={i} position={[s.cx * MM, (top + 0.2) * MM, -s.cy * MM]} rotation-x={-Math.PI / 2} renderOrder={10}>
          <planeGeometry args={[s.w * MM, s.d * MM]} />
          <meshBasicMaterial map={s.tex} transparent depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}
