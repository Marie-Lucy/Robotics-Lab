import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { Providers } from "@/components/Providers";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { VercelInsights } from "@/components/site/VercelInsights";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Robotics Lab: a robotics lab in your browser tab",
    template: "%s · Robotics Lab",
  },
  description: SITE_DESCRIPTION,
  metadataBase: new URL(SITE_URL),
  // og:image and twitter:image come from app/opengraph-image.tsx
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en", description: SITE_DESCRIPTION },
  twitter: { card: "summary_large_image", description: SITE_DESCRIPTION },
};

export const viewport: Viewport = {
  themeColor: "#6C889F",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${jakarta.variable} ${jetbrains.variable} h-full`}>
      <body className="flex min-h-full flex-col">
        <Providers>
          <SiteHeader />
          <div className="flex flex-1 flex-col">{children}</div>
          <SiteFooter />
        </Providers>
        <VercelInsights />
      </body>
    </html>
  );
}
