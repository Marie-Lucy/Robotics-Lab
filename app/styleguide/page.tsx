import type { Metadata } from "next";
import { StyleguideDemo } from "@/components/site/StyleguideDemo";

export const metadata: Metadata = { title: "Style guide", robots: { index: false } };

export default function StyleguidePage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-10 sm:px-6">
      <StyleguideDemo />
    </main>
  );
}
