"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { backdropSrc, hasLook, isUpload, type Look, type SectionKey } from "@/lib/invite-looks";
import type { InviteConfig } from "@/lib/invite";

/** A section with colours of its own has them behind it too. */
const backing = (look: Look) => look.bg || (look.theme || look.mode ? "plain" : "");

/** What a section's element carries for its look; its plain class name when it has none. */
export function lookProps(config: InviteConfig, key: SectionKey, className: string) {
  const look = config.looks[key];
  if (!hasLook(look)) return { className };
  const bg = backing(look);
  return {
    className: `${className} look`,
    "data-theme": look.theme || config.theme,
    "data-metal": config.metal,
    "data-mode": look.mode || config.looks.page.mode || undefined,
    "data-backed": bg ? true : undefined,
    // Over somebody's own picture or a film, words with no card under them keep to the lower part.
    "data-bare": bg && !look.card ? (isUpload(bg) ? "low" : true) : undefined,
    "data-card": look.card || undefined,
  };
}

/** What lies behind a section, or behind the whole page. Decoration only. */
export function Backdrop({ look, page = false }: { look: Look; page?: boolean }) {
  const bg = page ? look.bg : backing(look);
  if (!bg) return null;
  const { film, still } = backdropSrc(bg);
  return (
    <div className={`backdrop${page ? " backdrop--page" : ""}`} data-bg={isUpload(bg) ? "upload" : bg} style={{ "--shade": `${look.shade}%` } as CSSProperties} aria-hidden="true">
      {still ? (
        // eslint-disable-next-line @next/next/no-img-element -- already the size it is shown at
        <img key={still} className="backdrop__still" src={still} alt="" loading={page ? "eager" : "lazy"} decoding="async" />
      ) : null}
      {film ? <Film key={film} src={film} /> : null}
      {look.shade ? <span className="backdrop__shade" /> : null}
    </div>
  );
}

/** Whether to spend a guest's data and battery on moving pictures. */
export function mayPlay(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (connection?.saveData || /2g/.test(connection?.effectiveType ?? "")) return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * A silent loop. It is only downloaded as it comes near the screen, stops once
 * it is out of it, and stays unseen until it moves: where a phone won't play
 * it, the still under it is all there is.
 */
function Film({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video || !mayPlay()) return;
    // React leaves the attribute out, and phones only start a silent video by themselves.
    video.muted = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return video.pause();
        if (!video.src) video.src = src;
        video.play().catch(() => undefined);
      },
      { rootMargin: "40% 0px" },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, [src]);

  return <video ref={ref} className="backdrop__film" data-moving={moving || undefined} muted loop playsInline preload="none" tabIndex={-1} disablePictureInPicture onPlaying={() => setMoving(true)} />;
}

