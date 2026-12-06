import Script from "next/script";

/**
 * Vercel Web Analytics (visits) and Speed Insights (real visitors' Core Web Vitals),
 * loaded as Vercel's plain scripts instead of the npm packages: those pull optional
 * peer dependencies (SvelteKit, Vite 8) that conflict with this project's Vitest.
 *
 * Vercel serves both scripts from the site itself (/_vercel/...) once Analytics and
 * Speed Insights are switched on in the project dashboard. They only exist on Vercel,
 * so nothing is loaded in local builds. lazyOnload: they wait until the page is idle.
 */
export function VercelInsights() {
  if (!process.env.VERCEL) return null;
  return (
    <>
      <Script src="/_vercel/insights/script.js" strategy="lazyOnload" />
      <Script src="/_vercel/speed-insights/script.js" strategy="lazyOnload" />
    </>
  );
}
