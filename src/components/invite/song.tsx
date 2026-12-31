"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";

/**
 * The couple's song: only the sound of the uploaded video plays, looping. It
 * tries at once, which works where the browser already trusts the site; the
 * others allow sound only from a guest's own touch, so the first one on the
 * page starts it — the tap or the swipe that opens the envelope at the
 * latest. The small button under the light/dark toggle turns it off and on.
 */
export function Song({ src }: { src: string }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  /** The guest turned it off: nothing but the button brings it back. */
  const stopped = useRef(false);

  useEffect(() => {
    const audio = ref.current;
    if (!audio) return;
    const start = () => {
      if (!stopped.current && audio.paused) audio.play().catch(() => undefined);
    };
    const onTouch = (event: Event) => {
      // The button handles its own taps.
      if (!(event.target as Element | null)?.closest?.(".iv-song")) start();
    };
    start();
    // The end of a touch is what counts as the guest's own act; its beginning doesn't.
    const events = ["pointerup", "touchend", "click", "keydown"] as const;
    events.forEach((e) => document.addEventListener(e, onTouch, { capture: true, passive: true }));
    return () => events.forEach((e) => document.removeEventListener(e, onTouch, { capture: true }));
  }, []);

  function toggle(event: MouseEvent) {
    event.stopPropagation();
    const audio = ref.current;
    if (!audio) return;
    stopped.current = !audio.paused;
    if (audio.paused) audio.play().catch(() => undefined);
    else audio.pause();
  }

  return (
    <>
      <audio ref={ref} src={src} loop preload="auto" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      <button
        type="button"
        className="iv-mode iv-song"
        data-playing={playing || undefined}
        onClick={toggle}
        aria-label={playing ? "إيقاف الأغنية" : "تشغيل الأغنية"}
        aria-pressed={playing}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M9 18V5l11-2v13" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx="6" cy="18" r="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="17" cy="16" r="3" fill="none" stroke="currentColor" strokeWidth="1.6" />
          {playing ? null : <path d="M3 3l18 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />}
        </svg>
      </button>
    </>
  );
}
