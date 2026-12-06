"use client";

import { useEffect } from "react";
import { CopperButton } from "@/components/ui/CopperButton";

/** Shown when a page fails while running, inside the normal header and footer. */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 place-items-center px-4 py-16 sm:px-6">
      <div role="alert" className="glass w-full max-w-md rounded-[28px] p-8 text-center">
        <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-navy">Something shorted out</h1>
        <p className="mt-3 text-[15.5px] leading-relaxed text-slate">
          This page hit an error while it was running. Trying again usually works. Your saved progress is kept.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <CopperButton onClick={() => retry()}>Try again</CopperButton>
          <CopperButton href="/" variant="glass">
            Home
          </CopperButton>
        </div>
      </div>
    </main>
  );
}
