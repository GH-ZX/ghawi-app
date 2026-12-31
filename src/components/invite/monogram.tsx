import type { CSSProperties } from "react";
import { RINGS } from "@/lib/invite-mark";

type Props = {
  /** An uploaded logo; without one the page wears the two rings. */
  logoUrl?: string | null;
  /** Colour the logo's shape like the names around it, or show it as uploaded. */
  tint?: boolean;
  className?: string;
};

/**
 * The invitation's mark: the uploaded logo, or two interlocked rings under a
 * heart. A tinted logo is used as a mask, so one file follows every theme,
 * light and dark, and turns the seal's colour on the wax.
 */
export function Monogram({ logoUrl, tint = true, className = "" }: Props) {
  if (logoUrl && tint) {
    return <span className={`mono mono--mask ${className}`} style={{ "--logo": `url("${logoUrl}")` } as CSSProperties} role="img" aria-label="الشعار" />;
  }
  if (logoUrl) {
    // eslint-disable-next-line @next/next/no-img-element -- an uploaded file of any size, served from D1
    return <img className={`mono mono--img ${className}`} src={logoUrl} alt="الشعار" />;
  }
  return (
    <svg className={`mono ${className}`} viewBox="0 0 240 240" role="img" aria-label="خاتمان متشابكان">
      <g className="mono__rings">
        <circle cx={RINGS.left.cx} cy={RINGS.left.cy} r={RINGS.left.r} strokeWidth={RINGS.width} />
        <circle cx={RINGS.right.cx} cy={RINGS.right.cy} r={RINGS.right.r} strokeWidth={RINGS.width} />
      </g>
      <path className="mono__logo" d={RINGS.heart} />
    </svg>
  );
}
