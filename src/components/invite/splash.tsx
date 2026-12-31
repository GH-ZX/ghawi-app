"use client";

import { useEffect, useRef, useState } from "react";
import { Couple, Heart } from "./couple";
import { Monogram } from "./monogram";

type Props = {
  /** «تمّت دعوتك» over a guest's name, «دعوة خاصة» on the general link. */
  title: string;
  /** "الآنسة هيفاء"; empty on the general link. */
  to: string;
  /** Over the couple: "إلى حفل زفاف" for a guest, "لحضور حفل زفاف" on the general link. */
  line: string;
  text: string;
  skip: string;
  groom: string;
  bride: string;
  logo: { logoUrl: string | null; tint: boolean };
  onDone: () => void;
};

/** Long enough to read every line, then a soft fade. A tap skips ahead. */
const SHOW_MS = 3600;
const FADE_MS = 650;

/**
 * The first thing a guest sees: «تمّت دعوتك», their name, a warm line and
 * the couple, rising in one after another — then it fades into the
 * envelope.
 */
export function Splash({ title, to, line, text, skip, groom, bride, logo, onDone }: Props) {
  const [leaving, setLeaving] = useState(false);
  const done = useRef(onDone);

  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  useEffect(() => {
    document.documentElement.classList.add("iv-locked");
    const timer = window.setTimeout(() => setLeaving(true), SHOW_MS);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => done.current(), FADE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  return (
    <div
      className="splash"
      data-leaving={leaving || undefined}
      onClick={() => setLeaving(true)}
      role="dialog"
      aria-label={`${title} ${to || line}`}
    >
      <Monogram {...logo} className="splash__mono" />
      {to ? (
        <>
          <p className="splash__title">{title}</p>
          <h1 className="splash__name">{to}</h1>
        </>
      ) : (
        <>
          <p className="splash__title">{title}</p>
          <p className="splash__line">{line}</p>
          <Couple as="h1" groom={groom} bride={bride} className="splash__name splash__name--couple" />
        </>
      )}
      <span className="splash__rule" aria-hidden="true">
        <span />
        <Heart />
        <span />
      </span>
      <p className="splash__text">{text}</p>
      {to ? (
        <div className="splash__couple">
          {line ? <span>{line}</span> : null}
          <Couple groom={groom} bride={bride} />
        </div>
      ) : null}
      {skip ? <span className="splash__skip">{skip}</span> : null}
    </div>
  );
}
