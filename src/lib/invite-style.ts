/*
 * The invitation's drawings and finer choices: the drawing over the closing
 * blessing, the frames, the rule between lines, what stands between the two
 * names and how large they are, colours of the owner's own, and the order of
 * the sections. Safe to import from client and server.
 */

import { SECTION_KEYS, type SectionKey } from "@/lib/invite-looks";

export const EMBLEMS = ["wreath", "branch", "heart", "moon", "arch", "star", "rings", "none"] as const;
export type Emblem = (typeof EMBLEMS)[number];
export const EMBLEM_LABELS: Record<Emblem, string> = {
  wreath: "إكليل ورد",
  branch: "غصنان",
  heart: "قلب",
  moon: "هلال ونجوم",
  arch: "قوس",
  star: "نجمة ثمانية",
  rings: "خاتمان فقط",
  none: "بلا رسم",
};

/** The first card, around the two names. */
export const FRAMES = ["square", "arch", "circle", "corners", "floral", "none"] as const;
export type Frame = (typeof FRAMES)[number];
export const FRAME_LABELS: Record<Frame, string> = { square: "مربع", arch: "قوس", circle: "دائرة", corners: "زوايا", floral: "ورد", none: "بلا إطار" };

export const VERSE_FRAMES = ["title", "lines", "corners", "none"] as const;
export type VerseFrame = (typeof VERSE_FRAMES)[number];
export const VERSE_FRAME_LABELS: Record<VerseFrame, string> = { title: "مزخرف", lines: "خطّان", corners: "زوايا", none: "بلا إطار" };

export const DIVIDERS = ["heart", "leaf", "gem", "dots", "line"] as const;
export type Divider = (typeof DIVIDERS)[number];
export const DIVIDER_LABELS: Record<Divider, string> = { heart: "قلب", leaf: "ورق", gem: "ماسة", dots: "نقاط", line: "خط" };

export const JOINERS = ["heart", "waw", "amp", "rings"] as const;
export type Joiner = (typeof JOINERS)[number];
export const JOINER_LABELS: Record<Joiner, string> = { heart: "قلب", waw: "و", amp: "&", rings: "خاتمان" };

/** Between the first card and the farewell, which keep their places. */
export type MiddleKey = Exclude<SectionKey, "hero" | "end">;
export const MIDDLE_KEYS = SECTION_KEYS.filter((key): key is MiddleKey => key !== "hero" && key !== "end");

export const NAME_SIZE = { min: 70, max: 125, step: 5 } as const;

export type InviteStyle = {
  emblem: Emblem;
  frame: Frame;
  verse: VerseFrame;
  divider: Divider;
  joiner: Joiner;
  /** The two names, in % of the size the page picks for them. */
  names: number;
  /** "#rrggbb" in place of the theme's main colour and the ornaments'; "" leaves them. */
  main: string;
  trim: string;
  order: MiddleKey[];
};

export const DEFAULT_STYLE: InviteStyle = { emblem: "wreath", frame: "square", verse: "title", divider: "heart", joiner: "heart", names: 100, main: "", trim: "", order: MIDDLE_KEYS };

const HEX = /^#[0-9a-f]{6}$/;
const hex = (value: unknown) => (typeof value === "string" && HEX.test(value.toLowerCase()) ? value.toLowerCase() : "");
const one = <T extends string>(list: readonly T[], value: unknown, fallback: T): T => (list.includes(value as T) ? (value as T) : fallback);

export function sanitizeStyle(input: unknown): InviteStyle {
  const v = (input && typeof input === "object" ? input : {}) as Partial<Record<keyof InviteStyle, unknown>>;
  const d = DEFAULT_STYLE;
  const names = Math.round(Number(v.names ?? d.names));
  // Each section once, wherever the list puts it; one it leaves out goes to its usual place at the end.
  const asked = Array.isArray(v.order) ? v.order.filter((key): key is MiddleKey => MIDDLE_KEYS.includes(key as MiddleKey)) : [];
  return {
    emblem: one(EMBLEMS, v.emblem, d.emblem),
    frame: one(FRAMES, v.frame, d.frame),
    verse: one(VERSE_FRAMES, v.verse, d.verse),
    divider: one(DIVIDERS, v.divider, d.divider),
    joiner: one(JOINERS, v.joiner, d.joiner),
    names: Number.isFinite(names) ? Math.min(NAME_SIZE.max, Math.max(NAME_SIZE.min, names)) : d.names,
    main: hex(v.main),
    trim: hex(v.trim),
    order: [...new Set([...asked, ...MIDDLE_KEYS])],
  };
}

/* ------------------------------------------------------------------ *
 *  Colours of their own
 * ------------------------------------------------------------------ */

const channels = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
const luminance = (color: string) => {
  const [r, g, b] = channels(color).map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

/** The colour as picked, or as close to it as can be read on `paper`. */
export function readable(color: string, paper: string, least: number): string {
  const toward = luminance(paper) > 0.3 ? 0 : 255;
  for (let step = 0; step <= 20; step++) {
    const mixed = `#${channels(color).map((c) => Math.round(c + ((toward - c) * step) / 20).toString(16).padStart(2, "0")).join("")}`;
    if (contrast(mixed, paper) >= least) return mixed;
  }
  return toward ? "#ffffff" : "#000000";
}

/** The darkest of the themes' light papers, and the lightest of their dark ones. */
const LIGHT = "#f3e9df";
const DARK = "#33262b";

/** Their colours as the page's CSS takes them (`[data-own]` in invite.css), one for light and one for dark. */
export function ownColors({ main, trim }: Pick<InviteStyle, "main" | "trim">): { own: string | undefined; vars: Record<string, string> } {
  const vars: Record<string, string> = {};
  if (main) {
    const [light, dark] = [readable(main, LIGHT, 4.5), readable(main, DARK, 4.5)];
    Object.assign(vars, { "--own-main": light, "--own-main-dark": dark, "--own-ink": "#fffaf5", "--own-ink-dark": "#1b1214" });
  }
  if (trim) Object.assign(vars, { "--own-trim": readable(trim, LIGHT, 3), "--own-trim-dark": readable(trim, DARK, 4) });
  return { own: [main && "main", trim && "trim"].filter(Boolean).join(" ") || undefined, vars };
}
