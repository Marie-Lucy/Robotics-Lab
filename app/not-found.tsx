import type { Metadata } from "next";
import { CopperButton } from "@/components/ui/CopperButton";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="mx-auto grid w-full max-w-6xl flex-1 place-items-center px-4 py-16 sm:px-6">
      <div className="glass w-full max-w-md rounded-[28px] p-8 text-center">
        <p className="font-mono text-sm font-semibold tracking-wider text-copper-deep">ERROR 404</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.03em] text-navy">This trace leads nowhere</h1>
        <p className="mt-3 text-[15.5px] leading-relaxed text-slate">
          There is no page at this address. It may have moved, or the link has a typo.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <CopperButton href="/lab">Open the lab</CopperButton>
          <CopperButton href="/" variant="glass">
            Home
          </CopperButton>
        </div>
      </div>
    </main>
  );
}
