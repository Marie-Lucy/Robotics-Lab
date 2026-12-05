import type { Metadata } from "next";
import { Suspense } from "react";
import dynamic from "next/dynamic";

export const metadata: Metadata = { title: "Model check", robots: { index: false } };

const ModelViewer = dynamic(() => import("@/components/dev/ModelViewer").then((m) => m.ModelViewer));

export default function DevModelsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6">
      <Suspense fallback={null}>
        <ModelViewer />
      </Suspense>
    </main>
  );
}
