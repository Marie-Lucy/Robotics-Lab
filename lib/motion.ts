import type { Transition, Variants } from "motion/react";

/**
 * Shared motion tokens. Springy, never slow: most UI moves land in 200–400ms.
 */
export const spring = {
  /** Buttons, tabs, small UI. ~250ms */
  snappy: { type: "spring", stiffness: 520, damping: 34, mass: 0.8 },
  /** Panels and cards. ~350ms */
  panel: { type: "spring", stiffness: 320, damping: 30, mass: 0.9 },
  /** Progress fills. Slight overshoot feels like charge arriving. */
  fill: { type: "spring", stiffness: 180, damping: 24 },
} satisfies Record<string, Transition>;

/** Glass panels fade and slide in, blur to sharp. */
export const panelIn: Variants = {
  hidden: { opacity: 0, y: 14, filter: "blur(8px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { ...spring.panel, filter: { duration: 0.3 } } },
};

/** Parent that staggers its children in on load. */
export const staggerParent: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05, delayChildren: 0.12 } },
};

export const staggerChild: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: spring.snappy },
};
