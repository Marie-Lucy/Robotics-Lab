/**
 * Recording studio shots. Each preset plays once (about 3 seconds) and holds
 * its last frame; the cinematic orbit loops until another shot is picked.
 */
export type ShotId = "orbit" | "chip" | "solder" | "led" | "motor" | "carousel";

export type Shot = { id: ShotId; label: string; key: string; duration: number; loop?: boolean; blurb: string };

export const SHOTS: Shot[] = [
  { id: "orbit", label: "Cinematic orbit", key: "1", duration: 36, loop: true, blurb: "A slow camera orbit around the current board." },
  { id: "chip", label: "Chip drop", key: "2", duration: 3.2, blurb: "The main chip drops onto its footprint and the board powers up." },
  { id: "solder", label: "Solder joint", key: "3", duration: 3.6, blurb: "Close-up: the iron flows four shiny joints on a Nano header." },
  { id: "led", label: "LED blink", key: "4", duration: 3.2, blurb: "An LED on a breadboard blinks from pin 13, with glow." },
  { id: "motor", label: "Motor spin", key: "5", duration: 3.2, blurb: "A DC motor spins up through a transistor." },
  { id: "carousel", label: "Board carousel", key: "6", duration: 3.6, blurb: "The eight boards turn past on a turntable." },
];

/** "Play all" order: the presets back to back, about 17 seconds. */
export const REEL: ShotId[] = ["chip", "solder", "led", "motor", "carousel"];

export const shotById = (id: ShotId) => SHOTS.find((s) => s.id === id)!;

/**
 * The shot clock, shared by the 3D scene (which advances it) and the UI
 * (which draws the progress bar). Mutable on purpose: it changes every frame.
 */
export const studioClock = { t: 0, duration: 3, playing: false, loop: false, run: 0 };

export const easeInOut = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
