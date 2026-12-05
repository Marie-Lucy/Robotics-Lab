import type { Metadata } from "next";
import { Suspense } from "react";
import { LabShell } from "@/components/lab/LabShell";

export const metadata: Metadata = { title: "Lab" };

export default function LabPage() {
  // min height: the lab renders on the client, so the footer starts below the fold and never jumps
  return (
    <main className="mx-auto min-h-[100svh] w-full max-w-7xl flex-1 px-4 pt-8 sm:px-6">
      <Suspense fallback={null}>
        <LabShell />
      </Suspense>
    </main>
  );
}
