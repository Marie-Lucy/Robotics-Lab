import type { Metadata } from "next";
import { GLOSSARY } from "@/data/glossary";

export const metadata: Metadata = { title: "Learn" };

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

export default function LearnPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-10 sm:px-6">
      <div className="max-w-2xl">
        <h1 className="text-4xl font-extrabold tracking-[-0.035em] text-white sm:text-5xl">Words you’ll meet</h1>
        <p className="mt-3 text-[17px] text-white/90">Ten ideas behind every circuit in the lab, in plain English.</p>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[14rem_1fr]">
        <nav aria-label="Glossary terms" className="lg:sticky lg:top-24 lg:self-start">
          <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
            {GLOSSARY.map((g) => (
              <li key={g.term}>
                <a
                  href={`#${slug(g.term)}`}
                  className="block rounded-full px-3 py-1.5 text-sm font-semibold text-white/90 hover:bg-white/15 hover:text-white"
                >
                  {g.term}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="glass divide-y divide-line rounded-[28px]">
          {GLOSSARY.map((g) => (
            <section key={g.term} id={slug(g.term)} className="scroll-mt-24 p-6 sm:p-8">
              <h2 className="text-xl font-bold tracking-[-0.02em] text-navy">{g.term}</h2>
              <div className="mt-2 max-w-[65ch] space-y-2 text-[15.5px] leading-relaxed text-slate">
                {g.body.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
