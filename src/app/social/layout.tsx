import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { fontVariables } from "@/lib/fonts";
import { SITE_URL } from "@/lib/content";
import { getSiteContent } from "@/lib/site-server";
import { chromeColors, prePaintScript, presetCss, storeTheme } from "@/lib/theme";
import "@/styles/base.css";
import "@/styles/tones.css";
import "@/styles/social.css";

/*
 * ghawi.app/social — GH.'s link page, the one the printed QR opens. One page
 * in both languages: the markup carries Arabic and English side by side and
 * the pre-paint script below shows one, so the edge can cache a single copy
 * (worker.ts) and nobody sees the wrong language flash first.
 */

export const dynamic = "force-dynamic";

/**
 * Before paint: the language the visitor picked on ghawi.app (the same `lang`
 * cookie the site's switch sets), else their browser's first of Arabic and
 * English, else Arabic — GH.'s customers write Arabic.
 */
const langScript = `(function(d){try{var l=(document.cookie.match(/(?:^|; )lang=(ar|en)/)||[])[1];if(!l){var a=navigator.languages||[navigator.language||""];for(var i=0;i<a.length&&!l;i++){var p=String(a[i]).slice(0,2).toLowerCase();if(p==="ar"||p==="en")l=p}}l=l||"ar";d.lang=l;d.dir=l==="ar"?"rtl":"ltr";d.setAttribute("data-lang",l)}catch(e){}})(document.documentElement)`;

export async function generateMetadata(): Promise<Metadata> {
  const { en, ar } = await getSiteContent();
  return {
    metadataBase: new URL(SITE_URL),
    title: en.social.title,
    description: `${ar.social.description} · ${en.social.description}`,
    alternates: { canonical: "/social" },
    openGraph: {
      type: "profile",
      siteName: "ghawi.app",
      title: en.social.title,
      description: ar.social.description,
      url: "/social",
      locale: "ar_SY",
      alternateLocale: ["en_US"],
      images: [{ url: "/og.png", width: 1200, height: 630, alt: en.social.title, type: "image/png" }],
    },
    twitter: { card: "summary_large_image", title: en.social.title, description: en.social.description, images: ["/og.png"] },
    icons: {
      icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
      apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
    },
    formatDetection: { telephone: false },
  };
}

export function generateViewport(): Viewport {
  const chrome = chromeColors();
  const themeColor =
    storeTheme.mode === "system"
      ? [
          { media: "(prefers-color-scheme: light)", color: chrome.light },
          { media: "(prefers-color-scheme: dark)", color: chrome.dark },
        ]
      : chrome[storeTheme.mode];
  return { colorScheme: "light dark", themeColor, viewportFit: "cover" };
}

export default function SocialLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="ar"
      dir="rtl"
      data-lang="ar"
      data-preset={storeTheme.preset}
      data-site={storeTheme.preset}
      data-default={storeTheme.mode}
      className={fontVariables}
      // The pre-paint scripts set the language, preset and mode before React runs.
      suppressHydrationWarning
    >
      <head>
        <style id="theme" dangerouslySetInnerHTML={{ __html: presetCss() }} />
        <script dangerouslySetInnerHTML={{ __html: prePaintScript }} />
        <script dangerouslySetInnerHTML={{ __html: langScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
