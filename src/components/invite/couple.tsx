"use client";

import type { CSSProperties } from "react";
import { DividerMark, Rings } from "./drawings";
import { useStyle } from "./style-context";

/** How far two names shrink to share one line: 1 up to ten letters, less beyond, vowel marks not counted. */
const fit = (names: string) => Math.min(1, 10 / Math.max(1, names.replace(/[\u064B-\u065F\u0670\u0640]/g, "").length));

/**
 * The groom, a heart (or what the owner put in its place), and his bride,
 * named as the owner chooses: her name, or «كريمته».
 */
export function Couple({ groom, bride, className = "", as: Tag = "p" }: { groom: string; bride: string; className?: string; as?: "p" | "h1" }) {
  const { names } = useStyle();
  return (
    <Tag className={`couple ${className}`} style={{ "--fit": ((fit(groom + bride) * names) / 100).toFixed(3) } as CSSProperties}>
      <span className="couple__name">{groom}</span>
      <Joiner />
      <span className="couple__name">{bride}</span>
    </Tag>
  );
}

/** Between the two names. */
function Joiner() {
  const { joiner } = useStyle();
  if (joiner === "heart") return <Heart className="joiner" />;
  if (joiner === "rings") {
    return (
      <svg className="joiner joiner--rings" viewBox="-31 -20 62 40" role="img" aria-label="و">
        <Rings x={0} y={0} gem={false} />
      </svg>
    );
  }
  return <span className={`joiner joiner--${joiner}`}>{joiner === "waw" ? "و" : "&"}</span>;
}

export function Heart({ className = "" }: { className?: string }) {
  return (
    <svg className={`heart ${className}`} viewBox="0 0 32 30" role="img" aria-label="و">
      <path d="M16 28.5S2 19.6 2 10.2A7.7 7.7 0 0 1 16 5.6a7.7 7.7 0 0 1 14 4.6c0 9.4-14 18.3-14 18.3z" />
    </svg>
  );
}

/** A thin gold rule with the owner's mark at its centre. */
export function Divider({ className, reveal = false }: { className: string; reveal?: boolean }) {
  const { divider } = useStyle();
  return (
    <span className={className} aria-hidden="true" data-reveal={reveal || undefined}>
      <span />
      {divider === "heart" ? <Heart /> : divider === "line" ? null : <DividerMark kind={divider} />}
      <span />
    </span>
  );
}
