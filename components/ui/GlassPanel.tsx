"use client";

import { motion, type HTMLMotionProps } from "motion/react";
import { panelIn } from "@/lib/motion";

/** Frosted glass panel that fades and slides in, blur to sharp. */
export function GlassPanel({ className = "", children, ...rest }: HTMLMotionProps<"div">) {
  return (
    <motion.div
      variants={panelIn}
      initial="hidden"
      animate="show"
      className={`glass rounded-[28px] ${className}`}
      {...rest}
    >
      {children}
    </motion.div>
  );
}
