/*
 * The invitation's backgrounds. Each section may have a look of its own: a
 * theme, light or dark, a background, and whether its words sit on a card. The
 * whole page may have one behind everything, and the opening may be a film in
 * place of the envelope.
 *
 * A background is one word: "" (none), "plain" (the theme's colour), a
 * ready-made one (public/backdrops), or "<invitation>/<file>", a picture or a
 * video somebody uploaded. The file's first letter says which it is, so nothing
 * else about it needs keeping. Safe to import from client and server.
 */

/** Kept apart from invite.ts, which imports this. */
type ThemeCheck<T extends string> = (value: unknown) => value is T;

export const SECTION_KEYS = ["hero", "words", "when", "venues", "photos", "notes", "rsvp", "contact", "end"] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

/** What the editor calls each, and the class it has on the page. */
export const SECTIONS: Record<SectionKey, { label: string; at: string }> = {
  hero: { label: "البطاقة الأولى", at: "iv-hero" },
  words: { label: "نص الدعوة", at: "iv-words" },
  when: { label: "الموعد", at: "iv-when" },
  venues: { label: "الأماكن", at: "iv-venues" },
  photos: { label: "الصور", at: "gallery" },
  notes: { label: "الملاحظات", at: "iv-notes" },
  rsvp: { label: "تأكيد الحضور", at: "iv-rsvp" },
  contact: { label: "التواصل", at: "iv-contact" },
  end: { label: "الختام", at: "iv-end" },
};

export type Mode = "" | "light" | "dark";

export type Look<T extends string = string> = {
  /** "" follows the invitation. */
  theme: T | "";
  /** "" follows the guest's own choice of light or dark. */
  mode: Mode;
  bg: string;
  /** How much of the theme's colour lies over the background, 0–90 %. */
  shade: number;
  /** The words on a card of paper over the background. */
  card: boolean;
};

export const NO_LOOK: Look<never> = { theme: "", mode: "", bg: "", shade: 0, card: false };

export type Looks<T extends string = string> = { page: Look<T> } & Record<SectionKey, Look<T>>;
export const LOOK_KEYS = ["page", ...SECTION_KEYS] as const;
export type LookKey = (typeof LOOK_KEYS)[number];

/** Drawn for these invitations: stills that take the theme's colours, and short silent films with their own. */
export const READY_STILLS = ["silk", "marble", "arabesque"] as const;
export const READY_FILMS = ["film-silk", "film-petals", "film-night", "film-gold", "film-stars", "film-wine"] as const;
export type ReadyBackdrop = (typeof READY_STILLS)[number] | (typeof READY_FILMS)[number];
export const READY_BACKDROPS: readonly ReadyBackdrop[] = [...READY_STILLS, ...READY_FILMS];

export const BACKDROP_LABELS: Record<ReadyBackdrop, string> = {
  silk: "حرير",
  marble: "رخام",
  arabesque: "زخرفة",
  "film-silk": "حرير متحرك",
  "film-night": "حرير ليلي",
  "film-gold": "أضواء ذهبية",
  "film-petals": "بتلات ورد",
  "film-stars": "سماء ونجوم",
  "film-wine": "حرير عنابي",
};

/** "sero/v-<uuid>": whose upload, a video (v) or a picture (i), and its id. */
const UPLOAD = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?\/[iv]-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export const isUpload = (bg: unknown): bg is `${string}/${string}` => typeof bg === "string" && UPLOAD.test(bg);
export const isReady = (bg: unknown): bg is ReadyBackdrop => (READY_BACKDROPS as readonly unknown[]).includes(bg);
export const isBackdrop = (bg: unknown): bg is string => bg === "" || bg === "plain" || isReady(bg) || isUpload(bg);

export const isFilm = (bg: string) => (isUpload(bg) ? bg.split("/")[1].startsWith("v-") : bg.startsWith("film-"));

/** Where a background's file is, and the still that stands in for a film. */
export function backdropSrc(bg: string): { film: string | null; still: string | null } {
  if (isUpload(bg)) {
    const file = `/api/invite/media/${bg}`;
    return isFilm(bg) ? { film: file, still: `${file}?still=1` } : { film: null, still: file };
  }
  if (!isReady(bg) || bg === "arabesque") return { film: null, still: null };
  return isFilm(bg) ? { film: `/backdrops/${bg}.mp4`, still: `/backdrops/${bg}.jpg` } : { film: null, still: `/backdrops/${bg}.webp` };
}

/** A ready film's own ink, for words straight on it: the couple's colours can be lost in its folds. */
export const inkOf = (bg: string) => (isReady(bg) && isFilm(bg) ? bg : undefined);

export const hasLook = (look: Look) => Boolean(look.theme || look.mode || look.bg || look.card);

/** Sections whose words are on a card anyway. */
export const OWN_CARD: readonly SectionKey[] = ["rsvp"];

/** The ready films have colours of their own, so the words over them can't change with the guest's light or dark. */
const FILM_MODE: Partial<Record<string, Mode>> = { "film-silk": "light", "film-petals": "light", "film-night": "dark", "film-gold": "dark", "film-stars": "dark", "film-wine": "dark" };

/**
 * How a background is best read, set when it is picked: bare words over a
 * photo or a video are light on dark and it is dimmed; behind a card it is
 * left almost as it is.
 */
export function lookFor<T extends string>(key: LookKey, bg: string, before: Look<T>): Look<T> {
  if (!bg || bg === "plain") return { ...before, bg, shade: 0, card: key === "hero" || (Boolean(bg) && before.card) };
  const bare = key === "page" || key === "hero" || key === "end" || OWN_CARD.includes(key);
  const mode = FILM_MODE[bg] ?? (isUpload(bg) && bare ? "dark" : before.mode);
  const shade = isUpload(bg) ? (key === "page" ? 55 : bare ? 45 : 10) : key === "page" ? 45 : 15;
  return { ...before, bg, mode, shade, card: !bare };
}

/** Whole sets, one tap each. They leave alone a section that has somebody's own picture or video. */
const film = (bg: string, shade = 15): Look<never> => ({ theme: "", mode: FILM_MODE[bg] ?? "", bg, shade, card: false });
const dark = (bg: string): Look<never> => ({ theme: "", mode: "dark", bg, shade: 0, card: false });
const still = (bg: string, shade = 20, card = true): Look<never> => ({ theme: "", mode: "", bg, shade, card });
export const LOOK_SETS: { key: string; label: string; hint: string; looks: Partial<Looks<never>> }[] = [
  { key: "none", label: "بسيط", hint: "بلا خلفيات", looks: {} },
  {
    key: "cinema",
    label: "سينمائي",
    hint: "بداية وختام ليليان متحركان",
    looks: { hero: film("film-night"), words: still("silk"), venues: still("silk"), notes: still("marble"), end: film("film-gold") },
  },
  {
    key: "silk",
    label: "حرير",
    hint: "حرير فاتح من أول الدعوة لآخرها",
    looks: { hero: film("film-silk"), words: still("silk"), when: still("plain", 0, false), venues: still("silk"), notes: still("silk"), rsvp: still("plain", 0, false), end: film("film-silk") },
  },
  {
    key: "gold",
    label: "ليلة ذهبية",
    hint: "أضواء خلف الدعوة كلها",
    looks: { page: film("film-gold", 45) },
  },
  {
    key: "petals",
    label: "بتلات ورد",
    hint: "تتساقط بهدوء في البداية والختام",
    looks: { hero: film("film-petals"), words: still("marble"), notes: still("silk"), end: film("film-petals") },
  },
  {
    key: "stars",
    label: "ليلة نجوم",
    hint: "سماء واحدة خلف الدعوة كلها",
    looks: { page: film("film-stars", 25) },
  },
  {
    key: "wine",
    label: "عنابي ملكي",
    hint: "حرير عنابي وبطاقات فاتحة",
    looks: { hero: film("film-wine"), words: still("marble"), venues: still("marble"), notes: still("marble"), end: film("film-wine") },
  },
  {
    key: "arabesque",
    label: "زخرفة شرقية",
    hint: "نجوم ثمانية بلون الزخارف",
    looks: { hero: dark("arabesque"), words: still("arabesque", 0), notes: still("arabesque", 0), end: dark("arabesque") },
  },
];

export function applySet<T extends string>(looks: Looks<T>, set: (typeof LOOK_SETS)[number]): Looks<T> {
  return Object.fromEntries(LOOK_KEYS.map((key) => [key, isUpload(looks[key].bg) ? looks[key] : { ...(set.looks[key] ?? NO_LOOK) }])) as Looks<T>;
}

function sanitizeLook<T extends string>(input: unknown, isTheme: ThemeCheck<T>): Look<T> {
  const v = (input && typeof input === "object" ? input : {}) as Partial<Record<keyof Look, unknown>>;
  const shade = Math.round(Number(v.shade));
  return {
    theme: isTheme(v.theme) ? v.theme : "",
    mode: v.mode === "light" || v.mode === "dark" ? v.mode : "",
    bg: isBackdrop(v.bg) ? v.bg : "",
    shade: Number.isFinite(shade) ? Math.min(90, Math.max(0, shade)) : 0,
    card: v.card === true,
  };
}

export function sanitizeLooks<T extends string>(input: unknown, isTheme: ThemeCheck<T>): Looks<T> {
  const v = (input && typeof input === "object" ? input : {}) as Partial<Record<LookKey, unknown>>;
  const looks = Object.fromEntries(LOOK_KEYS.map((key) => [key, sanitizeLook(v[key], isTheme)])) as Looks<T>;
  // The first card's frame is there without being asked for: alone, it is no look.
  if (!hasLook({ ...looks.hero, card: false })) looks.hero = { ...NO_LOOK };
  return looks;
}

/** The page starts at the envelope, or with a film the guest sets going. */
export type Opening = { kind: "envelope" | "film"; bg: string };

export function sanitizeOpening(input: unknown): Opening {
  const v = (input && typeof input === "object" ? input : {}) as { kind?: unknown; bg?: unknown };
  const bg = isBackdrop(v.bg) && isFilm(v.bg) ? v.bg : "";
  return { kind: v.kind === "film" && bg ? "film" : "envelope", bg };
}
