"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { Logo } from "./Logo";
import { spring } from "@/lib/motion";

const NAV = [
  { href: "/lab", label: "Lab" },
  { href: "/learn", label: "Learn" },
];

export function SiteHeader() {
  const path = usePathname();
  return (
    <header className="sticky top-0 z-40 px-4 pt-3 sm:px-6">
      <nav className="glass mx-auto flex h-14 max-w-6xl items-center justify-between rounded-full pl-3 pr-2 sm:pl-4">
        <Link href="/" className="flex items-center gap-2.5 rounded-full pr-2 font-bold tracking-[-0.02em] text-navy">
          <Logo className="h-8 w-8" />
          <span className="text-[17px]">Robotics Lab</span>
        </Link>
        <ul className="flex items-center gap-1">
          {NAV.map((n) => {
            const active = path.startsWith(n.href);
            return (
              <li key={n.href}>
                <Link
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative block rounded-full px-4 py-2 text-[15px] font-semibold transition-colors ${
                    active ? "text-navy" : "text-navy/65 hover:text-navy"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="nav-pill"
                      transition={spring.snappy}
                      className="absolute inset-0 rounded-full bg-copper-light"
                    />
                  )}
                  <span className="relative">{n.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
