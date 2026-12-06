/**
 * The site's public address, for metadata, the sitemap and robots.txt.
 * Set NEXT_PUBLIC_SITE_URL for a custom domain; on Vercel the production domain is
 * picked up automatically (VERCEL_PROJECT_PRODUCTION_URL is exposed at build time).
 */
export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const SITE_NAME = "Robotics Lab";
export const SITE_DESCRIPTION =
  "Learn microcontrollers, GPIO pins, soldering and beginner circuits on realistic 3D boards. Free, in your browser, no kit needed.";
