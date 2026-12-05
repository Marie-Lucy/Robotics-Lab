import * as THREE from "three";
import { makeCanvas, toTexture, SILK_FONT } from "./canvas";

/**
 * Generic, code-drawn PCB top artwork. Each board supplies drawing callbacks;
 * this builds four canvas maps that share one layout:
 *   color      solder mask + faint copper traces + gold pads + white silkscreen
 *   roughness  mask fairly smooth, gold pads smoother, ink matte
 *   metalness  1 on exposed gold pads, 0 elsewhere
 *   clearcoat  lacquer on the mask only
 * Coordinates are board mm with a lower-left origin (y up), like the board data.
 */

export type Art = {
  ctx: CanvasRenderingContext2D;
  S: number;
  px: (x: number) => number;
  py: (y: number) => number;
  line: (pts: [number, number][], width: number) => void;
  text: (
    s: string,
    x: number,
    y: number,
    size: number,
    o?: { rot?: number; align?: CanvasTextAlign; weight?: number; font?: string },
  ) => void;
  rect: (cx: number, cy: number, w: number, h: number, lw?: number) => void;
  fillRect: (cx: number, cy: number, w: number, h: number, r?: number) => void;
  circle: (x: number, y: number, r: number, lw?: number) => void;
  dot: (x: number, y: number, r: number) => void;
  ring: (x: number, y: number, rIn: number, rOut: number) => void;
  poly: (pts: [number, number][], fill?: boolean) => void;
};

export function makeArt(ctx: CanvasRenderingContext2D, H: number, S: number): Art {
  const px = (x: number) => x * S;
  const py = (y: number) => (H - y) * S;
  return {
    ctx,
    S,
    px,
    py,
    line(pts, width) {
      ctx.lineWidth = width * S;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y))));
      ctx.stroke();
    },
    text(s, x, y, size, o = {}) {
      ctx.save();
      ctx.translate(px(x), py(y));
      if (o.rot) ctx.rotate(-o.rot);
      ctx.font = `${o.weight ?? 600} ${size * S}px ${o.font ?? SILK_FONT}`;
      ctx.textAlign = o.align ?? "center";
      ctx.textBaseline = "middle";
      ctx.fillText(s, 0, 0);
      ctx.restore();
    },
    rect(cx, cy, w, h, lw = 0.15) {
      ctx.lineWidth = lw * S;
      ctx.strokeRect(px(cx - w / 2), py(cy + h / 2), w * S, h * S);
    },
    fillRect(cx, cy, w, h, r = 0) {
      ctx.beginPath();
      ctx.roundRect(px(cx - w / 2), py(cy + h / 2), w * S, h * S, r * S);
      ctx.fill();
    },
    circle(x, y, r, lw = 0.15) {
      ctx.lineWidth = lw * S;
      ctx.beginPath();
      ctx.arc(px(x), py(y), r * S, 0, Math.PI * 2);
      ctx.stroke();
    },
    dot(x, y, r) {
      ctx.beginPath();
      ctx.arc(px(x), py(y), r * S, 0, Math.PI * 2);
      ctx.fill();
    },
    ring(x, y, rIn, rOut) {
      ctx.beginPath();
      ctx.arc(px(x), py(y), rOut * S, 0, Math.PI * 2);
      ctx.arc(px(x), py(y), rIn * S, 0, Math.PI * 2, true);
      ctx.fill("evenodd");
    },
    poly(pts, fill = true) {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y))));
      ctx.closePath();
      if (fill) ctx.fill();
      else ctx.stroke();
    },
  };
}

export type ArtworkSpec = {
  /** Cache key, one per board. */
  key: string;
  w: number;
  h: number;
  mask: string;
  /** px per mm. */
  S?: number;
  /** Copper seen through the mask. Drawn with a pale stroke already set. */
  traces?: (a: Art) => void;
  /** Exposed gold/tin pads. Fill style is set; draw shapes only. */
  metal?: (a: Art) => void;
  /** White ink. Fill and stroke are set to white. */
  silk?: (a: Art) => void;
  traceColor?: string;
  metalColor?: string;
  /** Strength of the mask's mottling (0–1). */
  mottle?: number;
};

export type BoardTextures = {
  color: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  metalness: THREE.CanvasTexture;
  clearcoat: THREE.CanvasTexture;
};

function build(spec: ArtworkSpec, withSilk: boolean): BoardTextures {
  const S = spec.S ?? 20;
  const cw = spec.w * S;
  const ch = spec.h * S;

  const layer = (draw?: (a: Art) => void, style = "#fff") => {
    const l = makeCanvas(cw, ch);
    if (draw) {
      l.ctx.fillStyle = style;
      l.ctx.strokeStyle = style;
      draw(makeArt(l.ctx, spec.h, S));
    }
    return l.c;
  };

  const silk = layer(withSilk ? spec.silk : undefined);
  const metal = layer(spec.metal, spec.metalColor ?? "#d9b25e");

  // colour
  const color = makeCanvas(cw, ch);
  color.ctx.fillStyle = spec.mask;
  color.ctx.fillRect(0, 0, cw, ch);
  const m = spec.mottle ?? 1;
  for (let i = 0; i < (cw * ch) / 900; i++) {
    const a = Math.random() * 0.035 * m;
    color.ctx.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
    const r = 2 + Math.random() * 6;
    color.ctx.fillRect(Math.random() * cw, Math.random() * ch, r, r);
  }
  if (spec.traces) {
    color.ctx.strokeStyle = spec.traceColor ?? "rgba(170,240,200,0.14)";
    color.ctx.fillStyle = spec.traceColor ?? "rgba(170,240,200,0.14)";
    spec.traces(makeArt(color.ctx, spec.h, S));
  }
  color.ctx.drawImage(metal, 0, 0);
  color.ctx.globalAlpha = 0.96;
  color.ctx.drawImage(silk, 0, 0);
  color.ctx.globalAlpha = 1;

  // the metal layer's shape in one flat grey, for the grey-scale maps
  const tint = (style: string) => {
    const t = makeCanvas(cw, ch);
    t.ctx.drawImage(metal, 0, 0);
    t.ctx.globalCompositeOperation = "source-in";
    t.ctx.fillStyle = style;
    t.ctx.fillRect(0, 0, cw, ch);
    return t.c;
  };
  const metalWhite = { c: tint("#fff") };

  // roughness: mask 0.37, gold 0.22, ink 1
  const rough = makeCanvas(cw, ch);
  rough.ctx.fillStyle = "rgb(95,95,95)";
  rough.ctx.fillRect(0, 0, cw, ch);
  rough.ctx.drawImage(tint("rgb(56,56,56)"), 0, 0);
  rough.ctx.drawImage(silk, 0, 0);

  // metalness
  const metalMap = makeCanvas(cw, ch);
  metalMap.ctx.fillStyle = "#000";
  metalMap.ctx.fillRect(0, 0, cw, ch);
  metalMap.ctx.drawImage(metalWhite.c, 0, 0);

  // clearcoat: lacquer everywhere except ink and pads
  const clear = makeCanvas(cw, ch);
  clear.ctx.fillStyle = "#fff";
  clear.ctx.fillRect(0, 0, cw, ch);
  clear.ctx.globalCompositeOperation = "destination-out";
  clear.ctx.drawImage(silk, 0, 0);
  clear.ctx.drawImage(metal, 0, 0);
  clear.ctx.globalCompositeOperation = "destination-over";
  clear.ctx.fillStyle = "#000";
  clear.ctx.fillRect(0, 0, cw, ch);

  const tex: BoardTextures = {
    color: toTexture(color.c),
    roughness: toTexture(rough.c, false),
    metalness: toTexture(metalMap.c, false),
    clearcoat: toTexture(clear.c, false),
  };
  // Extrude UVs are in mm, so scale them to 0..1 across the board.
  for (const t of Object.values(tex)) {
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.repeat.set(1 / spec.w, 1 / spec.h);
  }
  return tex;
}

const cache = new Map<string, { on: BoardTextures; off: BoardTextures }>();

/** Both silkscreen variants are built once per board and shared. */
export function boardTextures(spec: ArtworkSpec) {
  let t = cache.get(spec.key);
  if (!t) {
    t = { on: build(spec, true), off: build(spec, false) };
    cache.set(spec.key, t);
  }
  return t;
}

/** Common silkscreen pieces. */
export const silkKit = {
  /**
   * Labels just inside a row of pins (stick boards like the Nano or ESP32),
   * rotated to read along the short axis. `inward` is +1 if the board is above the row.
   */
  rowLabels(a: Art, pins: { x: number; y: number; silk: string }[], inward: 1 | -1, size = 0.9, gap = 1.5) {
    for (const p of pins) {
      if (!p.silk) continue;
      a.text(p.silk, p.x, p.y + inward * gap, size, { rot: Math.PI / 2, align: inward > 0 ? "left" : "right", weight: 700 });
    }
  },
  /** Tinned annular pads for a row of through-hole pins; the first can be square. */
  thtPads(a: Art, pins: { x: number; y: number }[], r = 0.8, squareFirst = false) {
    pins.forEach((p, i) => {
      if (i === 0 && squareFirst) a.fillRect(p.x, p.y, r * 2, r * 2, 0.1);
      else a.dot(p.x, p.y, r);
    });
  },
  /** Outline around a straight row of header pins. */
  headerFrame(a: Art, x0: number, x1: number, y: number, rows = 1, vertical = false) {
    const len = Math.abs(x1 - x0) + 2.54 + 0.4;
    const wid = rows * 2.54 + 0.4;
    const cx = (x0 + x1) / 2;
    if (vertical) a.rect(y, cx, wid, len, 0.15);
    else a.rect(cx, y, len, wid, 0.15);
  },
};
