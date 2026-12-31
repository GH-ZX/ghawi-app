"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { backdropSrc } from "@/lib/invite-looks";
import { mayPlay } from "./backdrop";
import { Couple } from "./couple";
import { Monogram } from "./monogram";

type Props = {
  bg: string;
  /** «تمّت دعوتك» or «دعوة خاصة», then the guest, or the occasion on the general link. */
  title: string;
  to: string;
  line: string;
  button: string;
  groom: string;
  bride: string;
  dateLine: string;
  logo: { logoUrl: string | null; tint: boolean };
  /** With a song on the page the film is silent; without one its own sound is heard. */
  silent: boolean;
  theme: string;
  metal: string;
  onOpened: () => void;
};

/** A longer film gives way to the invitation here; a tap does sooner. */
const LONGEST_MS = 12_000;
/** A film that hasn't begun by now isn't waited for. */
const PATIENCE_MS = 5000;
/** Matches invite.css. */
const FADE_MS = 900;

/**
 * The opening as a film, in place of the welcome screen and the envelope: its
 * first moment stands still behind the names until the guest taps, then it
 * plays, full screen and with nothing over it, and fades into the invitation.
 */
export function FilmOpening({ bg, title, to, line, button, groom, bride, dateLine, logo, silent, theme, metal, onOpened }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [phase, setPhase] = useState<"waiting" | "playing" | "leaving">("waiting");
  const [moving, setMoving] = useState(false);
  const done = useRef(onOpened);
  const { film, still } = backdropSrc(bg);

  useEffect(() => {
    done.current = onOpened;
  }, [onOpened]);

  const leave = useCallback(() => setPhase("leaving"), []);

  useEffect(() => {
    document.documentElement.classList.add("iv-locked");
    if (phase === "waiting") return;
    if (phase === "playing") {
      const timer = window.setTimeout(leave, moving ? LONGEST_MS : PATIENCE_MS);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => {
      document.documentElement.classList.remove("iv-locked");
      window.scrollTo({ top: 0 });
      done.current();
    }, FADE_MS);
    return () => window.clearTimeout(timer);
  }, [phase, moving, leave]);

  function open() {
    if (phase === "playing") return leave();
    if (phase === "leaving") return;
    const v = video.current;
    if (!v || !mayPlay()) return leave();
    v.muted = silent;
    setPhase("playing");
    v.play().catch(leave);
  }

  return (
    <div className="opening look" data-theme={theme} data-metal={metal} data-mode="dark" data-phase={phase} data-moving={moving || undefined} onClick={open} role="dialog" aria-label={`${title} ${to || line}`}>
      {still ? (
        // eslint-disable-next-line @next/next/no-img-element -- already the size it is shown at
        <img className="opening__pane" src={still} alt="" />
      ) : null}
      {film ? <video ref={video} className="opening__pane opening__film" src={film} preload="auto" playsInline disablePictureInPicture onPlaying={() => setMoving(true)} onEnded={leave} onError={() => phase === "playing" && leave()} /> : null}
      <div className="opening__words">
        <Monogram {...logo} className="opening__mono" />
        <p className="opening__title">{title}</p>
        <strong className="opening__to">{to || line}</strong>
        <Couple as="h1" groom={groom} bride={bride} className="opening__couple" />
        {dateLine ? <p className="opening__date">{dateLine}</p> : null}
        <button type="button" className="opening__button">
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
            <path d="M18 4.5v15L6 12z" fill="currentColor" />
          </svg>
          {button}
        </button>
      </div>
    </div>
  );
}
