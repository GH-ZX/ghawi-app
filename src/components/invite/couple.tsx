import type { CSSProperties } from "react";

/** How far two names shrink to share one line: 1 up to ten letters, less beyond, vowel marks not counted. */
const fit = (names: string) => Math.min(1, 10 / Math.max(1, names.replace(/[\u064B-\u065F\u0670\u0640]/g, "").length));

/**
 * The groom, a heart, and his bride, named as the owner chooses: her name,
 * or «كريمته».
 */
export function Couple({ groom, bride, className = "", as: Tag = "p" }: { groom: string; bride: string; className?: string; as?: "p" | "h1" }) {
  return (
    <Tag className={`couple ${className}`} style={{ "--fit": fit(groom + bride).toFixed(3) } as CSSProperties}>
      <span className="couple__name">{groom}</span>
      <Heart />
      <span className="couple__name">{bride}</span>
    </Tag>
  );
}

export function Heart({ className = "" }: { className?: string }) {
  return (
    <svg className={`heart ${className}`} viewBox="0 0 32 30" role="img" aria-label="و">
      <path d="M16 28.5S2 19.6 2 10.2A7.7 7.7 0 0 1 16 5.6a7.7 7.7 0 0 1 14 4.6c0 9.4-14 18.3-14 18.3z" />
    </svg>
  );
}
