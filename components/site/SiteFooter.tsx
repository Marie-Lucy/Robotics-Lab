import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="px-4 pb-6 pt-16 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 border-t border-white/25 pt-5 text-sm text-white/90 sm:flex-row sm:items-center sm:justify-between">
        <p className="font-medium">Every 3D model on this site was generated in code.</p>
        <div className="flex gap-5">
          <Link href="/lab" className="hover:text-white">Lab</Link>
          <Link href="/learn" className="hover:text-white">Learn</Link>
        </div>
      </div>
    </footer>
  );
}
