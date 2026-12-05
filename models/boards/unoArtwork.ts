import { SILK_FONT } from "../shared/canvas";
import { boardTextures } from "../shared/artwork";
import { UNO } from "@/data/boards";
import { UNO_HEADERS, UNO_PARTS, UNO_USB } from "./unoLayout";

/**
 * Procedural top-side artwork for the Uno: solder mask, copper traces seen
 * through the mask, and white silkscreen. Drawn in code into three canvases
 * (colour, roughness, clearcoat), so silkscreen reads matte and the mask glossy.
 *
 * The trace routing is illustrative, not the real Uno routing. The silkscreen
 * pin labels match the real board.
 */

export const UNO_MASK = "#0b6f86";
const W = UNO.size.w;
const H = UNO.size.h;
const S = 24; // px per mm

const px = (x: number) => x * S;
const py = (y: number) => (H - y) * S;

type Ctx = CanvasRenderingContext2D;

function line(ctx: Ctx, pts: [number, number][], width: number) {
  ctx.lineWidth = width * S;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y))));
  ctx.stroke();
}

/** Route from a to b: vertical, 45° diagonal, vertical (the classic PCB look). */
function dogleg(a: [number, number], b: [number, number], turnY: number): [number, number][] {
  const dx = b[0] - a[0];
  const dir = Math.sign(b[1] - a[1]) || 1;
  const diagEnd = turnY + dir * Math.abs(dx);
  return [a, [a[0], turnY], [b[0], diagEnd], b];
}

function drawTraces(ctx: Ctx) {
  ctx.strokeStyle = "rgba(160,235,240,0.16)";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const mcu = UNO_PARTS.mcu;
  const pinX = (k: number) => mcu.x + (k - 6.5) * 2.54;

  // main chip's top row to the digital header (in order, no crossings)
  const digital = UNO.pins.filter((p) => /^D\d+$/.test(p.id)).sort((a, b) => a.x - b.x);
  digital.forEach((p, k) => {
    const start: [number, number] = [pinX(k), mcu.y + 3.81];
    line(ctx, dogleg(start, [p.x, p.y], 24.2 + (k % 2) * 0.0), 0.3);
  });
  // bottom row to the analog header
  const analog = UNO.pins.filter((p) => /^A\d$/.test(p.id));
  analog.forEach((p, k) => {
    const start: [number, number] = [pinX(8 + k), mcu.y - 3.81];
    line(ctx, dogleg(start, [p.x, p.y], 10.9), 0.3);
  });
  // USB data pair to the USB chip
  for (const dy of [-0.5, 0.5]) {
    line(ctx, [[UNO_USB.x + UNO_USB.len / 2, UNO_USB.y + dy], [14.0, UNO_USB.y + dy], [16.4, UNO_PARTS.usbChip.y + dy]], 0.3);
  }
  // USB chip to the TX/RX LEDs and to the main chip's serial pins
  line(ctx, [[22.4, 38.6], [25.6, 38.4]], 0.25);
  line(ctx, [[22.4, 36.6], [25.6, 35.6]], 0.25);
  line(ctx, [[21.0, 34.9], [21.0, 31.5], [pinX(0) - 1.2, 31.5], [pinX(0) - 1.2, 22.2], [pinX(0), 21.0]], 0.25);
  // power: barrel jack -> 5 V regulator -> 5 V pin, wide traces
  ctx.strokeStyle = "rgba(160,235,240,0.13)";
  line(ctx, [[10.6, 7.6], [14.2, 7.6]], 1.2);
  line(ctx, [[20.8, 8.2], [22.4, 8.2], [24.4, 6.2], [38.1, 6.2], [38.1, 2.54]], 0.8);
  line(ctx, [[17.5, 11.6], [17.5, 13.8]], 1.0);
  line(ctx, [[24.0, 9.5], [35.56, 9.5], [35.56, 2.54]], 0.5);
  // ground stitching vias
  ctx.fillStyle = "rgba(170,240,245,0.22)";
  const vias: [number, number][] = [
    [9.2, 14.4], [12.4, 22.4], [24.4, 31.6], [34.6, 30.5], [38.6, 33.2], [56.4, 31.4], [61.2, 21.6],
    [12.8, 42.6], [24.6, 44.0], [33.2, 39.6], [52.6, 39.2], [44.4, 26.6], [7.2, 26.2], [5.0, 18.6],
  ];
  for (const [x, y] of vias) {
    ctx.beginPath();
    ctx.arc(px(x), py(y), 0.38 * S, 0, Math.PI * 2);
    ctx.fill();
  }
}

/* ------------------------------ silkscreen ------------------------------ */

function text(ctx: Ctx, s: string, x: number, y: number, size: number, opts: { rot?: boolean; align?: CanvasTextAlign; weight?: number } = {}) {
  ctx.save();
  ctx.translate(px(x), py(y));
  if (opts.rot) ctx.rotate(-Math.PI / 2);
  ctx.font = `${opts.weight ?? 600} ${size * S}px ${SILK_FONT}`;
  ctx.textAlign = opts.align ?? "center";
  ctx.textBaseline = "middle";
  ctx.fillText(s, 0, 0);
  ctx.restore();
}

function rect(ctx: Ctx, cx: number, cy: number, w: number, h: number, lw = 0.15) {
  ctx.lineWidth = lw * S;
  ctx.strokeRect(px(cx - w / 2), py(cy + h / 2), w * S, h * S);
}

function drawSilk(ctx: Ctx) {
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#ffffff";
  const P = UNO_PARTS;

  // header outlines (thin frames peeking out around the female headers)
  for (const h of Object.values(UNO_HEADERS)) {
    const cx = (h.x0 + h.x1) / 2;
    rect(ctx, cx, h.y, h.n * 2.54 + 0.5, 2.54 + 0.5);
  }
  // pin labels, rotated to read bottom-to-top, as printed on the real board
  for (const p of UNO.pins) {
    if (!p.silk) continue;
    if (p.y > 26) text(ctx, p.silk, p.x, 48.7, 1.12, { rot: true, align: "right" });
    else text(ctx, p.silk, p.x, 4.3, 1.12, { rot: true, align: "left" });
  }
  // group captions with bracket lines
  const bracket = (x0: number, x1: number, y: number, up: boolean) => {
    const t = up ? 0.6 : -0.6;
    line(ctx, [[x0, y + t], [x0, y], [x1, y], [x1, y + t]], 0.15);
  };
  text(ctx, "DIGITAL (PWM~)", 54.6, 42.6, 1.25, { weight: 700 });
  bracket(45.2, 64.0, 43.6, true);
  text(ctx, "POWER", 38.1, 10.4, 1.25, { weight: 700 });
  bracket(29.9, 46.3, 9.5, false);
  text(ctx, "ANALOG IN", 57.15, 10.4, 1.25, { weight: 700 });
  bracket(50.2, 64.1, 9.5, false);

  // LEDs and their labels
  text(ctx, "L", P.ledL.x - 2.0, P.ledL.y, 1.15, { weight: 700 });
  text(ctx, "TX", P.ledTx.x - 2.3, P.ledTx.y, 1.0, { weight: 700 });
  text(ctx, "RX", P.ledRx.x - 2.3, P.ledRx.y, 1.0, { weight: 700 });
  text(ctx, "ON", P.ledOn.x - 2.4, P.ledOn.y, 1.15, { weight: 700 });
  for (const l of [P.ledL, P.ledTx, P.ledRx, P.ledOn]) rect(ctx, l.x, l.y, 2.1, 1.4, 0.12);

  // reset, ICSP headers
  text(ctx, "RESET", P.reset.x, P.reset.y - 2.7, 1.0, { weight: 700 });
  rect(ctx, P.reset.x, P.reset.y, 6.8, 4.2, 0.12);
  text(ctx, "ICSP", P.icsp.x - 2.9, P.icsp.y, 1.05, { rot: true, weight: 700 });
  rect(ctx, P.icsp.x, P.icsp.y, 5.4, 7.9);
  text(ctx, "ICSP", P.icspUsb.x, P.icspUsb.y - 2.3, 1.0, { weight: 700 });
  rect(ctx, P.icspUsb.x, P.icspUsb.y, 7.9, 5.4);
  // pin-1 dots
  for (const [x, y] of [
    [P.icsp.x - 1.27 - 1.9, P.icsp.y + 2.54],
    [P.icspUsb.x - 2.54, P.icspUsb.y + 1.27 + 1.9],
    [P.usbChip.x - 3.4, P.usbChip.y + 3.4],
  ]) {
    ctx.beginPath();
    ctx.arc(px(x), py(y), 0.32 * S, 0, Math.PI * 2);
    ctx.fill();
  }

  // part outlines
  rect(ctx, P.usbChip.x, P.usbChip.y, 6.2, 6.2, 0.12);
  ctx.lineWidth = 0.15 * S;
  ctx.beginPath();
  ctx.roundRect(px(P.crystal.x - 6.6), py(P.crystal.y + 2.9), 13.2 * S, 5.8 * S, 2.6 * S);
  ctx.stroke();
  for (const c of [P.capA, P.capB]) {
    ctx.beginPath();
    ctx.arc(px(c.x), py(c.y), 3.6 * S, 0, Math.PI * 2);
    ctx.stroke();
    text(ctx, "+", c.x - 2.2, c.y + 2.4, 1.3, { weight: 700 });
  }
  rect(ctx, P.reg5.x, P.reg5.y + 0.6, 7.4, 8.0, 0.12);
  rect(ctx, P.opamp.x, P.opamp.y, 5.6, 6.6, 0.12);
  // DIP socket outline with its notch
  const m = P.mcu;
  rect(ctx, m.x, m.y, 37.6, 10.6, 0.15);

  // product text (plain lettering, no logo)
  ctx.lineWidth = 0.3 * S;
  ctx.beginPath();
  ctx.roundRect(px(40.2), py(37.4), 15.6 * S, 6.4 * S, 1.2 * S);
  ctx.stroke();
  text(ctx, "UNO", 48.0, 34.2, 4.8, { weight: 800 });
  text(ctx, "ARDUINO", 48.0, 29.2, 2.0, { weight: 800 });
}

/* -------------------------------- build -------------------------------- */

/** Both variants are built once (in the shared artwork cache) and reused. */
export function unoTextures() {
  return boardTextures({
    key: "uno",
    w: W,
    h: H,
    mask: UNO_MASK,
    S,
    traces: (a) => drawTraces(a.ctx),
    silk: (a) => drawSilk(a.ctx),
  });
}
