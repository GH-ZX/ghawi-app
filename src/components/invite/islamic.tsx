import type { Emblem, VerseFrame } from "@/lib/invite-style";
import { EmblemDrawing } from "./drawings";

/*
 * Two marks of an Islamic wedding:
 *
 *   VerseCartouche: the verse, by default in a cartouche with pointed ogee
 *   ends, as on the title of a manuscript.
 *
 *   Blessing: the blessing before the farewell, under a drawing.
 *
 * Strokes and fills follow the theme's gold, ink and paper.
 */

export function VerseCartouche({ text, cite, frame }: { text: string; cite: string; frame: VerseFrame }) {
  return (
    <figure className="verse" data-frame={frame} data-reveal>
      <div className="verse__frame">
        {frame === "title" ? <OgeeCap className="verse__cap verse__cap--start" /> : null}
        <blockquote className="verse__text">
          <span aria-hidden="true">﴿</span>
          {text}
          <span aria-hidden="true">﴾</span>
        </blockquote>
        {frame === "title" ? <OgeeCap className="verse__cap verse__cap--end" /> : null}
      </div>
      {cite ? <figcaption className="verse__cite">{cite}</figcaption> : null}
    </figure>
  );
}

/** One pointed end of the cartouche; stretches to the frame's height. */
function OgeeCap({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 34 120" preserveAspectRatio="none" aria-hidden="true">
      <path className="verse__cap-fill" d="M34 1H24C15 1 11 31 2 60c9 29 13 59 22 59h10z" />
      <path className="verse__cap-line" d="M34 1H24C15 1 11 31 2 60c9 29 13 59 22 59h10" />
      <path className="verse__cap-line verse__cap-line--thin" d="M34 7H26C19 7 16 34 9 60c7 26 10 53 17 53h8" />
    </svg>
  );
}

/** The Prophet's blessing for a newly married couple, under a drawing (drawings.tsx). */
export function Blessing({ text, emblem }: { text: string; emblem: Emblem }) {
  return (
    <figure className="blessing" data-reveal>
      <EmblemDrawing kind={emblem} className="blessing__mark" />
      <figcaption className="blessing__text">{text}</figcaption>
    </figure>
  );
}
