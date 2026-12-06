/**
 * Detects WebGL that runs on the CPU (SwiftShader, llvmpipe, Microsoft Basic
 * Render). There every frame costs hundreds of milliseconds, so scenes start
 * in their light mode and skip decorative animation.
 */
let cached: boolean | null = null;

export function isSoftwareGL(): boolean {
  if (cached !== null) return cached;
  if (typeof document === "undefined") return false;
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") ?? c.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return (cached = true);
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    cached = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    cached = false;
  }
  return cached;
}

/**
 * Phones, small tablets and low-end machines: touch-first screens under 820 px on their
 * short side, or machines with both 4 CPU cores or fewer and 4 GB of memory or less
 * (memory is only reported by Chromium browsers).
 */
export function isLowEndDevice(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const nav = navigator as Navigator & { deviceMemory?: number };
    const touchSmall = window.matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 820;
    const fewCores = (nav.hardwareConcurrency ?? 8) <= 4;
    const littleMemory = (nav.deviceMemory ?? 8) <= 4;
    return touchSmall || (fewCores && littleMemory);
  } catch {
    return false;
  }
}

/**
 * Whether a lab scene starts in its light mode (no ambient occlusion, no multisampling,
 * 1x pixel ratio, fewer shadow passes). The full mode costs too much on software WebGL
 * and on phones, where it blocks the page for seconds while it loads. On other machines
 * the scene's PerformanceMonitor still drops to light mode if frames get slow.
 */
export function startsLow(): boolean {
  return isSoftwareGL() || isLowEndDevice();
}

/**
 * Pixel ratio for a scene's light mode: 1x on software WebGL, where every pixel costs CPU
 * time, but up to 1.5x elsewhere, so phone screens (2–3x) stay sharp enough to read the
 * silkscreen.
 */
export function lightDpr(): number | [number, number] {
  return isSoftwareGL() ? 1 : [1, 1.5];
}
