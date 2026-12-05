"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { useState, type ReactNode, type PointerEvent } from "react";
import { spring } from "@/lib/motion";

const MotionLink = motion.create(Link);

type Spark = { id: number; x: number; y: number };

type Props = {
  children: ReactNode;
  variant?: "primary" | "glass";
  href?: string;
  onClick?: () => void;
  className?: string;
  type?: "button" | "submit";
  disabled?: boolean;
  "aria-label"?: string;
};

const base =
  "relative inline-flex items-center justify-center gap-2 rounded-full px-6 h-12 text-[15px] font-semibold tracking-[-0.01em] select-none outline-offset-4 disabled:opacity-50 disabled:pointer-events-none";

const variants = {
  // Navy ink on copper keeps contrast above 4.5:1 (white on copper is ~3.4:1).
  primary: "bg-copper text-navy shadow-[0_8px_24px_-10px_rgb(168_98_47/0.8)]",
  glass: "glass text-navy",
};

/**
 * Pill button. Hover: a thin copper line traces the border like a PCB trace.
 * Press: a small spark pulse where the pointer landed.
 */
export function CopperButton({
  children,
  variant = "primary",
  href,
  onClick,
  className = "",
  type = "button",
  disabled,
  ...rest
}: Props) {
  const reduce = useReducedMotion();
  const [sparks, setSparks] = useState<Spark[]>([]);

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    if (reduce) return;
    const r = e.currentTarget.getBoundingClientRect();
    const spark = { id: e.timeStamp, x: e.clientX - r.left, y: e.clientY - r.top };
    setSparks((s) => [...s.slice(-3), spark]);
  };

  const inner = (
    <>
      <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
        <motion.rect
          x="-3"
          y="-3"
          width="calc(100% + 6px)"
          height="calc(100% + 6px)"
          rx="999"
          pathLength={1}
          fill="none"
          stroke={variant === "primary" ? "#0A1D37" : "#C47A45"}
          strokeWidth={1.25}
          strokeLinecap="round"
          strokeDasharray="1 1"
          variants={{
            rest: { strokeDashoffset: 1, opacity: 0 },
            hover: {
              strokeDashoffset: 0,
              opacity: 0.9,
              transition: { strokeDashoffset: { duration: 0.38, ease: [0.22, 1, 0.36, 1] }, opacity: { duration: 0.08 } },
            },
          }}
        />
      </svg>
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
      {sparks.map((s) => (
        <SparkPulse key={s.id} x={s.x} y={s.y} onDone={() => setSparks((all) => all.filter((a) => a.id !== s.id))} />
      ))}
    </>
  );

  const shared = {
    className: `${base} ${variants[variant]} ${className}`,
    initial: "rest" as const,
    animate: "rest" as const,
    whileHover: "hover",
    whileTap: { scale: 0.97 },
    transition: spring.snappy,
    onPointerDown,
  };

  if (href) {
    return (
      <MotionLink href={href} {...shared} aria-label={rest["aria-label"]}>
        {inner}
      </MotionLink>
    );
  }
  return (
    <motion.button type={type} onClick={onClick} disabled={disabled} {...shared} aria-label={rest["aria-label"]}>
      {inner}
    </motion.button>
  );
}

const RAYS = [0, 60, 120, 180, 240, 300];

function SparkPulse({ x, y, onDone }: { x: number; y: number; onDone: () => void }) {
  return (
    <span aria-hidden className="pointer-events-none absolute z-20" style={{ left: x, top: y }}>
      <motion.span
        className="absolute -left-3 -top-3 h-6 w-6 rounded-full border border-copper-light"
        initial={{ scale: 0.2, opacity: 0.9 }}
        animate={{ scale: 1.6, opacity: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        onAnimationComplete={onDone}
      />
      {RAYS.map((deg) => {
        const rad = (deg * Math.PI) / 180;
        return (
          <motion.span
            key={deg}
            className="absolute -left-[1.5px] -top-[1.5px] h-[3px] w-[3px] rounded-full bg-white shadow-[0_0_6px_2px_rgb(243_227_214/0.9)]"
            initial={{ x: 0, y: 0, opacity: 1 }}
            animate={{ x: Math.cos(rad) * 16, y: Math.sin(rad) * 16, opacity: 0 }}
            transition={{ duration: 0.32, ease: "easeOut" }}
          />
        );
      })}
    </span>
  );
}
