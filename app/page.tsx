import { HeroCopy } from "@/components/landing/HeroCopy";
import { HeroStage } from "@/components/landing/HeroStage";
import { PcbTraceBackground } from "@/components/landing/PcbTraceBackground";
import { ModesOverview } from "@/components/landing/ModesOverview";

export default function Home() {
  return (
    <main className="relative">
      {/* hero */}
      <section className="relative isolate overflow-hidden">
        <PcbTraceBackground className="absolute inset-0 -z-10" />
        <div className="mx-auto grid max-w-6xl items-center gap-4 px-4 pb-6 pt-8 sm:px-6 lg:min-h-[calc(100svh-4.5rem)] lg:grid-cols-[minmax(0,26rem)_1fr] lg:gap-0 lg:pt-0">
          <HeroCopy />
          <div className="relative -mx-4 h-[56svh] min-h-[320px] sm:-mx-6 lg:mx-0 lg:-mr-24 lg:h-[min(78svh,720px)]">
            <HeroStage />
          </div>
        </div>
      </section>

      <ModesOverview />
    </main>
  );
}
