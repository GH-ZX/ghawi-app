/*
 * The mark of an invitation that has no logo of its own yet: two interlocked
 * rings under a small heart. Nobody's initials, so it suits any couple. The
 * page draws it as SVG (components/invite/monogram.tsx); images made off the
 * page (link preview, tab icon, QR cards) use the string versions here.
 */
import type { InviteConfig } from "@/lib/invite";

/** In a 240 × 240 box. */
export const RINGS = {
  left: { cx: 92, cy: 142, r: 50 },
  right: { cx: 148, cy: 142, r: 50 },
  heart: "M120 76S88 57 88 37.5A17.5 17.5 0 0 1 120 27a17.5 17.5 0 0 1 32 10.5C152 57 120 76 120 76z",
  width: 9,
} as const;

const ringsSvg = (ink: string) =>
  `<g fill="none" stroke="${ink}" stroke-width="${RINGS.width}">` +
  `<circle cx="${RINGS.left.cx}" cy="${RINGS.left.cy}" r="${RINGS.left.r}"/>` +
  `<circle cx="${RINGS.right.cx}" cy="${RINGS.right.cy}" r="${RINGS.right.r}"/></g>` +
  `<path fill="${ink}" d="${RINGS.heart}"/>`;

const svg = (inner: string, size = 240) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="${size}" height="${size}">${inner}</svg>`;

export const ringsMark = (ink: string, size = 240) => svg(ringsSvg(ink), size);

/** The fine double ring with four gems that frames a mark in images. */
export const markFrame = (gold: string, size = 240) =>
  svg(
    `<circle cx="120" cy="120" r="110" fill="none" stroke="${gold}" stroke-width="1.6"/>` +
      `<circle cx="120" cy="120" r="103" fill="none" stroke="${gold}" stroke-width=".8"/>` +
      `<path fill="${gold}" d="M120 2.5l4.5 7.5-4.5 7.5-4.5-7.5zM120 222.5l4.5 7.5-4.5 7.5-4.5-7.5zM2.5 120l7.5-4.5 7.5 4.5-7.5 4.5zM222.5 120l7.5-4.5 7.5 4.5-7.5 4.5z"/>`,
    size,
  );

/** An uploaded logo as stored: a data: URL taken apart. */
export type LogoFile = { type: string; base64: string };

const DATA_URL = /^data:(image\/(?:png|jpeg|webp|svg\+xml));base64,([A-Za-z0-9+/=]+)$/;

export function parseLogo(dataUrl: string | null | undefined): LogoFile | null {
  const match = dataUrl ? DATA_URL.exec(dataUrl) : null;
  return match ? { type: match[1], base64: match[2] } : null;
}

export const logoSrc = (logo: LogoFile) => `data:${logo.type};base64,${logo.base64}`;

const decode = (base64: string) => new TextDecoder().decode(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));

export const svgSrc = (text: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;

/**
 * An SVG logo in one colour, whatever it was drawn in: its shapes go through
 * a filter that keeps only their outline. Null for anything but an SVG.
 */
export function tintLogo(logo: LogoFile, ink: string): string | null {
  if (logo.type !== "image/svg+xml") return null;
  const text = decode(logo.base64).replace(/<\?xml[^>]*\?>|<!DOCTYPE[^>]*>|<!--[\s\S]*?-->/g, "").trim();
  const open = /^<svg\b[^>]*>/.exec(text)?.[0];
  if (!open || !text.endsWith("</svg>")) return null;
  const inner = text.slice(open.length, -"</svg>".length);
  return (
    `${open}<defs><filter id="iv-tint" x="-5%" y="-5%" width="110%" height="110%">` +
    `<feFlood flood-color="${ink}"/><feComposite in2="SourceAlpha" operator="in"/></filter></defs>` +
    `<g filter="url(#iv-tint)">${inner}</g></svg>`
  );
}

/** Two hex colours mixed: 0 is `a`, 1 is `b`. */
export function mix(a: string, b: string, amount: number): string {
  const at = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(at(a, i) + (at(b, i) - at(a, i)) * amount).toString(16).padStart(2, "0")).join("")}`;
}

/** A short stand-in for what the link picture was drawn from, so an edit gives it a new address. */
export function pictureVersion(config: Pick<InviteConfig, "theme" | "metal" | "logoTint" | "style">, versions: { logo: string | null; share: string | null }): string {
  const seed = [versions.share, versions.logo, config.theme, config.metal, config.logoTint, ...[config.style.main, config.style.trim].filter(Boolean)].join("|");
  let hash = 5381;
  for (const ch of seed) hash = ((hash << 5) + hash + ch.charCodeAt(0)) >>> 0;
  return hash.toString(36);
}
