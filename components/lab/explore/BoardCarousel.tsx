"use client";

import { motion } from "motion/react";
import { useEffect, useRef } from "react";
import { BOARDS, BOARD_ORDER } from "@/data/boards";
import type { BoardId } from "@/data/types";
import { useExploreStore } from "@/store/useExploreStore";
import { spring } from "@/lib/motion";

/**
 * The 8 boards as a scroll-snapping row of chips with arrow buttons.
 * Keyboard: it is a radio group, so Left / Right / Home / End move the
 * choice and Tab leaves the group.
 */
export function BoardCarousel() {
  const boardId = useExploreStore((s) => s.boardId);
  const setBoard = useExploreStore((s) => s.setBoard);
  const listRef = useRef<HTMLDivElement>(null);
  const idx = BOARD_ORDER.indexOf(boardId);

  // keep the chosen chip in view
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-board="${boardId}"]`);
    el?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [boardId]);

  const go = (i: number, focus = false) => {
    const n = BOARD_ORDER.length;
    const id = BOARD_ORDER[(i + n) % n];
    setBoard(id);
    if (focus) listRef.current?.querySelector<HTMLElement>(`[data-board="${id}"]`)?.focus();
  };

  const onKey = (e: React.KeyboardEvent) => {
    const map: Record<string, number> = { ArrowRight: idx + 1, ArrowDown: idx + 1, ArrowLeft: idx - 1, ArrowUp: idx - 1, Home: 0, End: BOARD_ORDER.length - 1 };
    if (e.key in map) {
      e.preventDefault();
      go(map[e.key], true);
    }
  };

  return (
    <div className="glass flex items-center gap-1 rounded-[24px] p-1.5">
      <Arrow dir={-1} onClick={() => go(idx - 1)} />
      <div
        ref={listRef}
        role="radiogroup"
        aria-label="Choose a board"
        onKeyDown={onKey}
        className="no-scrollbar flex flex-1 snap-x snap-mandatory gap-1 overflow-x-auto scroll-px-1"
      >
        {BOARD_ORDER.map((id) => (
          <Chip key={id} id={id} on={id === boardId} onPick={() => setBoard(id)} />
        ))}
      </div>
      <Arrow dir={1} onClick={() => go(idx + 1)} />
    </div>
  );
}

function Chip({ id, on, onPick }: { id: BoardId; on: boolean; onPick: () => void }) {
  const b = BOARDS[id];
  return (
    <button
      role="radio"
      aria-checked={on}
      tabIndex={on ? 0 : -1}
      data-board={id}
      onClick={onPick}
      className="relative shrink-0 snap-start rounded-[18px] px-4 py-2 text-left outline-offset-2"
    >
      {on && (
        <motion.span
          layoutId="board-chip"
          transition={spring.snappy}
          className="absolute inset-0 rounded-[18px] bg-navy shadow-[0_6px_18px_-8px_rgba(10,29,55,0.6)]"
        />
      )}
      <span className={`relative block whitespace-nowrap text-[14.5px] font-bold ${on ? "text-white" : "text-navy"}`}>{b.short}</span>
      <span className={`relative block whitespace-nowrap text-[11.5px] font-medium ${on ? "text-white/75" : "text-slate"}`}>
        {b.kind === "Microcontroller" ? "Microcontroller" : "Computer"}
      </span>
    </button>
  );
}

function Arrow({ dir, onClick }: { dir: 1 | -1; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label={dir < 0 ? "Previous board" : "Next board"}
      className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-navy hover:bg-white/80"
    >
      <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden>
        <path d={dir < 0 ? "M12.5 4.5 7 10l5.5 5.5" : "M7.5 4.5 13 10l-5.5 5.5"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
