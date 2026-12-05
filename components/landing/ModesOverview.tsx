"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { staggerChild, staggerParent } from "@/lib/motion";
import { BOARD_LIST } from "@/data/boardList";

const MODES = [
  {
    href: "/lab?mode=explore",
    title: "Explore",
    body: "Pick a board and hover any pin. You'll see what it does in plain English.",
    icon: "M4 12h6l2-3h8M14 9V5",
    dot: 12,
  },
  {
    href: "/lab?mode=build",
    title: "Build",
    body: "Place each part on a bare board, then solder every joint until the power LED turns on.",
    icon: "M4 18h5l3-6 3 6h5M12 12V5",
    dot: 18,
  },
  {
    href: "/lab?mode=wire",
    title: "Wire",
    body: "Connect LEDs, buttons, sensors and motors on a breadboard, then watch current flow.",
    icon: "M4 6h5l3 3v6l3 3h5",
    dot: 6,
  },
  {
    href: "/lab?mode=projects",
    title: "Projects",
    body: "Seven guided builds, from a blinking LED to a sweeping servo, each with a real Arduino sketch you can edit and run.",
    icon: "M4 15h4l2-4 3 7 2-5h5",
    dot: 15,
  },
];

export function ModesOverview() {
  return (
    <section className="mx-auto w-full max-w-6xl px-4 sm:px-6">
      <motion.div
        variants={staggerParent}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, margin: "-80px" }}
        className="glass grid gap-px overflow-hidden rounded-[28px] bg-line/70 md:grid-cols-2 lg:grid-cols-4"
      >
        {MODES.map((m) => (
          <motion.div key={m.title} variants={staggerChild} className="bg-white/85">
            <Link href={m.href} className="group flex h-full flex-col gap-3 p-7 outline-offset-[-4px]">
              <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden>
                <path d={m.icon} fill="none" stroke="#C47A45" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="4" cy={m.dot} r="1.9" fill="#0A1D37" />
              </svg>
              <h2 className="text-xl font-bold tracking-[-0.02em] text-navy">{m.title}</h2>
              <p className="text-[15px] leading-relaxed text-slate">{m.body}</p>
              <span className="mt-auto pt-2 text-sm font-semibold text-copper-deep underline-offset-4 group-hover:underline">
                Open {m.title.toLowerCase()} mode
              </span>
            </Link>
          </motion.div>
        ))}
      </motion.div>

      <div className="mt-14">
        <h2 className="text-2xl font-bold tracking-[-0.02em] text-white">Eight real boards, modelled from their drawings</h2>
        <p className="mt-2 max-w-[60ch] text-[15px] text-white/85">
          Seven microcontrollers and one single-board computer, so you can see how they differ.
        </p>
        <motion.ul
          variants={staggerParent}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-60px" }}
          className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          {BOARD_LIST.map((b) => (
            <motion.li key={b.id} variants={staggerChild} className="glass rounded-2xl px-5 py-4">
              <p className="font-semibold text-navy">{b.name}</p>
              <p className="mt-0.5 text-sm text-slate">{b.kind}</p>
            </motion.li>
          ))}
        </motion.ul>
      </div>
    </section>
  );
}
