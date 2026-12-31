"use client";

import type { ReactNode } from "react";
import { DividerMark, EmblemDrawing, Rings, Spray } from "@/components/invite/drawings";
import { arabicDigits } from "@/lib/invite";
import { SECTIONS } from "@/lib/invite-looks";
import {
  DIVIDER_LABELS,
  DIVIDERS,
  EMBLEM_LABELS,
  EMBLEMS,
  FRAME_LABELS,
  FRAMES,
  JOINER_LABELS,
  JOINERS,
  NAME_SIZE,
  VERSE_FRAME_LABELS,
  VERSE_FRAMES,
  type Divider,
  type Frame,
  type InviteStyle,
  type Joiner,
  type MiddleKey,
  type VerseFrame,
} from "@/lib/invite-style";

/* The editor's drawings, frames and small marks, each shown as it looks; the owner's own colours; the order of the sections. */

type Change = (change: Partial<InviteStyle>) => void;

const HEART = "M16 28.5S2 19.6 2 10.2A7.7 7.7 0 0 1 16 5.6a7.7 7.7 0 0 1 14 4.6c0 9.4-14 18.3-14 18.3z";

const NOTHING = <path d="M22 78L78 22" stroke="currentColor" strokeWidth="1.5" opacity=".45" />;
const CORNERS = "M14 34V14H34M66 14H86V34M86 66V86H66M34 86H14V66";
const FRAME_SHAPES: Record<Frame, ReactNode> = {
  square: <path d="M14 14H86V86H14zM20 20H80V80H20z" />,
  arch: <path d="M20 90V46A30 30 0 0 1 80 46V90zM26 84V47A24 24 0 0 1 74 47V84z" />,
  circle: (
    <>
      <circle cx="50" cy="50" r="38" />
      <circle cx="50" cy="50" r="33" />
    </>
  ),
  corners: <path d={CORNERS} strokeWidth="2.5" />,
  floral: null,
  none: NOTHING,
};
const VERSE_SHAPES: Record<VerseFrame, ReactNode> = {
  title: <path d="M22 28H78C86 28 88 42 94 50 88 58 86 72 78 72H22C14 72 12 58 6 50 12 42 14 28 22 28z" />,
  lines: <path d="M14 28H86M28 33H72M14 72H86M28 67H72" />,
  corners: <path d="M10 42V28H24M76 28H90V42M90 58V72H76M24 72H10V58" strokeWidth="2" />,
  none: NOTHING,
};

function Shapes<T extends string>({ label, hint, list, labels, value, draw, onPick }: { label: string; hint?: string; list: readonly T[]; labels: Record<T, string>; value: T; draw: (kind: T) => ReactNode; onPick: (kind: T) => void }) {
  return (
    <div className="field ivp__wide">
      <span className="field__label">{label}</span>
      <div className="ivs__shapes" role="radiogroup" aria-label={label}>
        {list.map((kind) => (
          <button key={kind} type="button" role="radio" aria-checked={value === kind} className="ivs__shape press" onClick={() => onPick(kind)}>
            <span className="ivs__drawn">{draw(kind)}</span>
            {labels[kind]}
          </button>
        ))}
      </div>
      {hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

const Outline = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    {children}
  </svg>
);
const HeartShape = () => (
  <svg viewBox="-10 -10 52 50" aria-hidden="true">
    <path d={HEART} fill="currentColor" />
  </svg>
);

const drawDivider = (kind: Divider) => (kind === "heart" ? <HeartShape /> : kind === "line" ? <Outline><path d="M12 50H88" /></Outline> : <DividerMark kind={kind} />);
const drawJoiner = (kind: Joiner) =>
  kind === "heart" ? (
    <HeartShape />
  ) : kind === "rings" ? (
    <svg viewBox="-34 -26 68 52" aria-hidden="true">
      <Rings x={0} y={0} gem={false} />
    </svg>
  ) : (
    <span className="ivs__letter">{JOINER_LABELS[kind]}</span>
  );

export function ShapesEditor({ style, onChange, go }: { style: InviteStyle; onChange: Change; go: (section: string) => void }) {
  const pick = (change: Partial<InviteStyle>, section: string) => {
    onChange(change);
    go(section);
  };
  return (
    <>
      <Shapes label="الرسم مع الدعاء قبل الختام" list={EMBLEMS} labels={EMBLEM_LABELS} value={style.emblem} draw={(kind) => (kind === "none" ? <Outline>{NOTHING}</Outline> : <EmblemDrawing kind={kind} />)} onPick={(emblem) => pick({ emblem }, "iv-end")} />
      <Shapes
        label="إطار الاسمين في البطاقة الأولى"
        hint="فوق صورة أو فيديو يظهر الإطار إن كان «إطار حول الاسمين» مفعّلاً في «الخلفيات والفيديو»."
        list={FRAMES}
        labels={FRAME_LABELS}
        value={style.frame}
        draw={(kind) => (kind === "floral" ? <Spray /> : <Outline>{FRAME_SHAPES[kind]}</Outline>)}
        onPick={(frame) => pick({ frame }, "iv-hero")}
      />
      <Shapes label="بين الاسمين" list={JOINERS} labels={JOINER_LABELS} value={style.joiner} draw={drawJoiner} onPick={(joiner) => pick({ joiner }, "iv-hero")} />
      <label className="field ivp__wide">
        <span className="field__label">حجم الاسمين: {arabicDigits(style.names)}٪</span>
        <input className="ivl__range" type="range" min={NAME_SIZE.min} max={NAME_SIZE.max} step={NAME_SIZE.step} value={style.names} onChange={(e) => pick({ names: Number(e.target.value) }, "iv-hero")} />
      </label>
      <Shapes label="إطار الآية" list={VERSE_FRAMES} labels={VERSE_FRAME_LABELS} value={style.verse} draw={(kind) => <Outline>{VERSE_SHAPES[kind]}</Outline>} onPick={(verse) => pick({ verse }, "iv-words")} />
      <Shapes label="الفاصل بين السطور" list={DIVIDERS} labels={DIVIDER_LABELS} value={style.divider} draw={drawDivider} onPick={(divider) => pick({ divider }, "iv-words")} />
    </>
  );
}

/** Two colours of their own over the theme's; blank leaves the theme's. */
export function OwnColors({ style, theme, onChange }: { style: InviteStyle; theme: { main: string; trim: string }; onChange: Change }) {
  return (
    <div className="field ivp__wide">
      <span className="field__label">ألوان من اختياركم</span>
      <div className="ivs__colors">
        {(["main", "trim"] as const).map((key) => (
          <div key={key} className="ivs__color">
            <label>
              <input type="color" value={style[key] || theme[key].toLowerCase()} onChange={(e) => onChange({ [key]: e.target.value })} />
              <span>{key === "main" ? "الأسماء والأزرار" : "الزخارف"}</span>
            </label>
            {style[key] ? (
              <button type="button" className="btn btn--xs btn--ghost press" onClick={() => onChange({ [key]: "" })}>
                لون الثيم
              </button>
            ) : (
              <span className="muted small">لون الثيم</span>
            )}
          </div>
        ))}
      </div>
      <span className="hint">إن كان اللون فاتحاً أو غامقاً بحيث لا يُقرأ، تعدّله الدعوة قليلاً وحدها. الفيديوهات الجاهزة لها ألوان كتابتها.</span>
    </div>
  );
}

export function OrderEditor({ order, hidden, onChange, go }: { order: MiddleKey[]; hidden: (key: MiddleKey) => boolean; onChange: Change; go: (section: string) => void }) {
  function move(from: number, by: number) {
    const next = [...order];
    next.splice(from + by, 0, ...next.splice(from, 1));
    onChange({ order: next });
    go(SECTIONS[order[from]].at);
  }
  return (
    <div className="field ivp__wide">
      <ol className="ivs__order">
        {order.map((key, i) => (
          <li key={key} data-off={hidden(key) || undefined}>
            <span>
              {SECTIONS[key].label}
              {hidden(key) ? <span className="muted small"> · لا يظهر الآن</span> : null}
            </span>
            <button type="button" className="btn btn--xs btn--soft press" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`${SECTIONS[key].label}: لفوق`}>
              ↑
            </button>
            <button type="button" className="btn btn--xs btn--soft press" disabled={i === order.length - 1} onClick={() => move(i, 1)} aria-label={`${SECTIONS[key].label}: لتحت`}>
              ↓
            </button>
          </li>
        ))}
      </ol>
      <span className="hint">البطاقة الأولى تبقى أولاً، والختام آخراً.</span>
    </div>
  );
}
