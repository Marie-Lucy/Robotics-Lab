"use client";

import { Component, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  /** Shown instead of the 3D scene when it cannot run. Defaults to the "no 3D" card. */
  fallback?: ReactNode;
};

/**
 * Keeps a failing 3D scene from taking the whole page down. The usual cause is a
 * browser without WebGL (hardware acceleration switched off, a locked-down school
 * computer, a very old GPU): three.js then throws while creating its renderer, and
 * without a boundary React would replace the entire page with an error screen.
 */
export class SceneBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn("3D scene could not start:", error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return this.props.fallback === undefined ? <NoWebGL /> : this.props.fallback;
  }
}

/** Fills the scene's frame with a short explanation and how to fix it. */
export function NoWebGL() {
  return (
    <div role="status" className="absolute inset-0 grid place-items-center p-6">
      <div className="glass max-w-sm rounded-[22px] p-5 text-center">
        <p className="text-base font-bold text-navy">This browser can’t show 3D</p>
        <p className="mt-2 text-sm leading-relaxed text-slate">
          The lab draws its boards with WebGL, which is switched off or not available here. Turning on hardware
          acceleration in your browser settings, or trying another browser, usually fixes it.
        </p>
      </div>
    </div>
  );
}
