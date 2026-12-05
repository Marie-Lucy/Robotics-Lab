"use client";

import { MotionConfig } from "motion/react";

/**
 * reducedMotion="user": when the OS asks for reduced motion, motion skips
 * transform and layout animation but keeps opacity/colour, so everything
 * still works without decorative movement.
 */
export function Providers({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
