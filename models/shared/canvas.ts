import * as THREE from "three";

/**
 * Helpers for drawing surface detail (silkscreen, chip markings) into canvas
 * textures. Everything is drawn in code; no image files.
 */

export const SILK_FONT = `"Helvetica Neue", Arial, sans-serif`;

export function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext("2d")!;
  return { c, ctx };
}

export function toTexture(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

/**
 * Laser-etched marking for an epoxy package top. Returns a texture for a
 * w × h mm face. Text lines are drawn light grey, slightly soft, like a laser mark.
 */
export function chipMarking(
  w: number,
  h: number,
  lines: string[],
  opts: { pin1?: "tl" | "none"; pxPerMm?: number; rotate?: boolean } = {},
) {
  const s = opts.pxPerMm ?? 40;
  const { c, ctx } = makeCanvas(w * s, h * s);
  ctx.fillStyle = "#18191c";
  ctx.fillRect(0, 0, c.width, c.height);
  // faint mould texture
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.025})`;
    ctx.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2);
  }
  if (opts.pin1 === "tl") {
    ctx.beginPath();
    ctx.arc(s * 0.8, s * 0.8, s * 0.35, 0, Math.PI * 2);
    ctx.fillStyle = "#0d0e10";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(c.width / 2, c.height / 2);
  if (opts.rotate) ctx.rotate(-Math.PI / 2);
  const span = opts.rotate ? c.height : c.width;
  const lineH = Math.min((opts.rotate ? c.width : c.height) / (lines.length + 1.2), span / 9);
  ctx.fillStyle = "rgba(205,208,212,0.78)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  lines.forEach((l, i) => {
    const size = i === 0 ? lineH * 0.82 : lineH * 0.62;
    ctx.font = `600 ${size}px ${SILK_FONT}`;
    const y = (i - (lines.length - 1) / 2) * lineH;
    ctx.fillText(l, 0, y, span * 0.9);
  });
  ctx.restore();
  return toTexture(c);
}
