import { ImageResponse } from "next/og";
import { LogoMark } from "@/components/site/LogoMark";

/** The link preview (WhatsApp, Discord, social posts), drawn in code like the icons. */
export const alt = "Robotics Lab: a robotics lab in your browser tab";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/* A few copper PCB traces with via pads, as plain boxes */
const TRACES: { x: number; y: number; w: number; h: number }[] = [
  { x: 760, y: 120, w: 300, h: 6 },
  { x: 1054, y: 120, w: 6, h: 180 },
  { x: 820, y: 300, w: 240, h: 6 },
  { x: 790, y: 470, w: 290, h: 6 },
  { x: 790, y: 400, w: 6, h: 76 },
  { x: 900, y: 200, w: 6, h: 100 },
];
const PADS = [
  [760, 123],
  [1057, 300],
  [820, 303],
  [793, 400],
  [1080, 473],
  [903, 200],
];

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#6C889F", fontFamily: "sans-serif" }}>
        {TRACES.map((t, i) => (
          <div key={i} style={{ position: "absolute", left: t.x, top: t.y, width: t.w, height: t.h, background: "#C47A45", opacity: 0.55, borderRadius: 3 }} />
        ))}
        {PADS.map(([x, y], i) => (
          <div key={i} style={{ position: "absolute", left: x - 11, top: y - 11, width: 22, height: 22, borderRadius: 11, border: "5px solid #F3E3D6", background: "#C47A45" }} />
        ))}
        <div
          style={{
            position: "absolute",
            left: 70,
            top: 80,
            width: 660,
            height: 470,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            padding: "0 56px",
            borderRadius: 40,
            background: "rgba(243,246,249,0.94)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <LogoMark size={64} />
            <div style={{ fontSize: 34, fontWeight: 700, color: "#0A1D37" }}>Robotics Lab</div>
          </div>
          <div style={{ marginTop: 30, fontSize: 64, fontWeight: 800, lineHeight: 1.05, color: "#0A1D37", letterSpacing: -2 }}>
            A robotics lab in your browser tab
          </div>
          <div style={{ marginTop: 24, fontSize: 28, lineHeight: 1.35, color: "#475569" }}>
            Inspect real boards, solder one together and wire circuits. Free, no kit needed.
          </div>
        </div>
      </div>
    ),
    size,
  );
}
