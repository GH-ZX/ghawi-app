"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { backdropSrc, hasLook, inkOf, isUpload, type Look, type SectionKey } from "@/lib/invite-looks";
import type { InviteConfig } from "@/lib/invite";
import { ownColors } from "@/lib/invite-style";
import { film, mayPlay } from "./film";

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
    // A theme picked for this very section brings its own colours.
    "data-own": look.theme ? undefined : ownColors(config.style).own,
    "data-mode": look.mode || config.looks.page.mode || undefined,
    "data-backed": bg ? true : undefined,
    // Over somebody's own picture or a film, words with no card under them keep to the lower part.
    "data-bare": bg && !look.card ? (isUpload(bg) ? "low" : true) : undefined,
    "data-ink": look.card || look.theme ? undefined : inkOf(bg),
    "data-card": look.card || undefined,
  };
}

/** What lies behind a section, or behind the whole page. Decoration only. */
export function Backdrop({ look, page = false }: { look: Look; page?: boolean }) {
  const bg = page ? look.bg : backing(look);
  if (!bg) return null;
  const { film: moving, still } = backdropSrc(bg);
  return (
    <div className={`backdrop${page ? " backdrop--page" : ""}`} data-bg={isUpload(bg) ? "upload" : bg} style={{ "--shade": `${look.shade}%` } as CSSProperties} aria-hidden="true">
      {still ? <Still key={still} src={still} eager={page} /> : null}
      {moving ? <Film key={moving} src={moving} /> : null}
      {look.shade ? <span className="backdrop__shade" /> : null}
    </div>
  );
}

/** Fades in once it is all there, over the theme's own colour, rather than drawing itself line by line. */
function Still({ src, eager }: { src: string; eager: boolean }) {
  const [ready, setReady] = useState(false);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- already the size it is shown at
    <img
      // One that came before the page was live has already had its load event.
      ref={(img) => void (img?.complete && img.naturalWidth && setReady(true))}
      className="backdrop__still"
      data-ready={ready || undefined}
      src={src}
      alt=""
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      onLoad={() => setReady(true)}
    />
  );
}

/**
 * A silent loop over its still. It is asked for as it comes near the screen,
 * shows itself only once it has all arrived and moves (film.ts), and stops
 * while it is out of sight. A phone that won't have it keeps the still.
 */
function Film({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video || !mayPlay()) return;
    // React leaves the attribute out, and phones only start a silent video by themselves.
    video.muted = true;
    let near = false;
    let tries = 0;
    let again = 0;
    const show = () =>
      void film(src).then((whole) => {
        if (!near) return;
        // The connection dropped on the way: a few more goes, while it is still being looked at.
        if (!whole) return void (tries++ < 3 && (again = window.setTimeout(show, 15_000)));
        if (video.src !== whole) video.src = whole;
        video.play().catch(() => undefined);
      });
    const observer = new IntersectionObserver(
      ([entry]) => {
        near = entry.isIntersecting;
        window.clearTimeout(again);
        if (near) show();
        else video.pause();
      },
      { rootMargin: "40% 0px" },
    );
    observer.observe(video);
    return () => {
      near = false;
      window.clearTimeout(again);
      observer.disconnect();
    };
  }, [src]);

  return <video ref={ref} className="backdrop__film" data-moving={moving || undefined} muted loop playsInline preload="none" tabIndex={-1} disablePictureInPicture onPlaying={() => setMoving(true)} />;
}
