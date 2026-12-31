/*
 * The invitations — shared types, defaults, validation and formatting. Safe
 * to import from client and server. Where each one lives: invite-domains.ts;
 * every fixed phrase on the page: invite-texts.ts.
 *
 * Everything a page says lives in D1 (`invite_data`, one 'config' row per
 * invitation), edited from Admin → Other or by the invitation's owner at
 * <its address>/edit. DEFAULT_CONFIG is the neutral sample a new invitation
 * starts from, and fills gaps in a stored one. No real names belong here.
 */

import { sanitizeLooks, sanitizeOpening, type Looks, type Opening } from "@/lib/invite-looks";
import { DEFAULT_STYLE, readable, sanitizeStyle, type InviteStyle } from "@/lib/invite-style";
import { sanitizeTexts, DEFAULT_TEXTS, type InviteTexts } from "@/lib/invite-texts";

export type PartyKey = "men" | "women";
export type Parties = PartyKey | "both";
export const PARTY_KEYS: PartyKey[] = ["men", "women"];

export const INVITE_THEMES = ["ivory", "navy", "blush", "terracotta", "white", "sage"] as const;
export type InviteTheme = (typeof INVITE_THEMES)[number];

export const THEME_LABELS: Record<InviteTheme, string> = {
  navy: "كحلي احتفالي",
  blush: "بودرة ووردي",
  ivory: "عنابي وعاجي",
  terracotta: "ترابي دافئ",
  white: "أبيض وأسود",
  sage: "زيتوني",
};

/** Swatches for the admin: background, main colour, gold. */
export const THEME_SWATCHES: Record<InviteTheme, [string, string, string]> = {
  navy: ["#F7F4EE", "#1C2B4B", "#B8924A"],
  blush: ["#FBF3F1", "#B5677A", "#B88A5A"],
  ivory: ["#FAF6EC", "#7A1F2B", "#B08D45"],
  terracotta: ["#F7EFE6", "#B2532C", "#B98B4E"],
  white: ["#FFFFFF", "#141414", "#8C8C8C"],
  sage: ["#F3F4EE", "#4E6141", "#A08A4E"],
};

/*
 * The ornament colour — frames, rules, the heart, small titles — chosen
 * apart from the theme. "gold" keeps each theme's own; "theme" uses its
 * main colour. Pearl is white on dark pages and a pale pearl grey on light
 * ones, where pure white would vanish.
 */
export const INVITE_METALS = ["gold", "silver", "rosegold", "pearl", "theme"] as const;
export type InviteMetal = (typeof INVITE_METALS)[number];

export const METAL_LABELS: Record<InviteMetal, string> = {
  gold: "ذهبي",
  silver: "فضي",
  rosegold: "ذهبي وردي",
  pearl: "أبيض لؤلؤي",
  theme: "بلون الثيم",
};

/** The ornament colour on a light page, for images drawn off the page (QR cards). */
export function metalColor(metal: InviteMetal, theme: InviteTheme): string {
  if (metal === "silver") return "#8A9099";
  if (metal === "rosegold") return "#B27868";
  if (metal === "pearl") return "#A9A39A";
  if (metal === "theme") return THEME_SWATCHES[theme][1];
  return THEME_SWATCHES[theme][2];
}

/** What an invitation's pictures are drawn in off the page (link picture, tab icon, QR cards): paper, main colour, ornaments. */
export function pictureColors({ theme, metal, style }: Pick<InviteConfig, "theme" | "metal" | "style">): { paper: string; main: string; gold: string } {
  const [paper, themeMain] = THEME_SWATCHES[theme];
  const main = style.main ? readable(style.main, paper, 4.5) : themeMain;
  return { paper, main, gold: style.trim ? readable(style.trim, paper, 3) : metal === "theme" ? main : metalColor(metal, theme) };
}

export function isInviteMetal(value: unknown): value is InviteMetal {
  return typeof value === "string" && (INVITE_METALS as readonly string[]).includes(value);
}

/** Font pairings for the whole invitation: a display face for names and a text face. */
export const INVITE_FONTS = ["classic", "naskh", "messiri", "kufi", "marhey", "cairo"] as const;
export type InviteFont = (typeof INVITE_FONTS)[number];

export const FONT_LABELS: Record<InviteFont, string> = {
  classic: "رقعة مع نسخ (كلاسيكي)",
  naskh: "نسخ أميري",
  messiri: "المسيري (أنيق)",
  kufi: "ريم كوفي (عصري)",
  marhey: "مرحي (مرح واحتفالي)",
  cairo: "القاهرة (بسيط)",
};

export const RULE_ICONS = ["child", "smoke", "heart", "clock", "camera", "gift"] as const;
export type RuleIcon = (typeof RULE_ICONS)[number];

/** One party's place. Both parties start together, at InviteConfig.startsAt. */
export type InviteEvent = {
  /** Off: the party has no place on the page at all. */
  enabled: boolean;
  title: string;
  venue: string;
  address: string;
  mapUrl: string;
  /** "lat,lng" read from mapUrl (short links are followed when saved); "" when unknown. */
  mapCoords: string;
  note: string;
};

export type InviteRule = { icon: RuleIcon; title: string; text: string };

/** auto: live until the day itself ends, then the thank-you page. */
export const INVITE_STATUSES = ["auto", "live", "ended"] as const;
export type InviteStatus = (typeof INVITE_STATUSES)[number];

export type InviteConfig = {
  /** "حفل زفاف", "حفل خطوبة"… — every phrase with {المناسبة} follows it. */
  occasion: string;
  groomName: string;
  groomShort: string;
  /** How the bride appears beside the groom: her name, or "كريمته". */
  brideDisplay: string;
  /** Shown before the father's name, e.g. "الأستاذ"; may be empty. */
  groomFatherTitle: string;
  groomFather: string;
  groomFatherDeceased: boolean;
  brideFatherTitle: string;
  brideFather: string;
  brideFatherDeceased: boolean;
  /** Shown after a deceased father's name, e.g. "رحمه الله". */
  deceasedLabel: string;
  opening: string;
  /** One sentence; its names come from tokens (see TOKENS). */
  invitationLine: string;
  personalLine: string;
  /** The heading over the gentle requests. */
  notesTitle: string;
  closing: string;
  families: string;
  /** The WhatsApp message sent with a link; {اسم المدعو} and {الرابط}. */
  shareMessage: string;
  rules: InviteRule[];
  events: Record<PartyKey, InviteEvent>;
  /** When both parties start, venue wall-clock "YYYY-MM-DDTHH:mm"; empty until set. */
  startsAt: string;
  /** The venues' offset from UTC, e.g. "+03:00" (Syria). */
  utcOffset: string;
  /** The Hijri date and the countdown under the calendar. */
  hijriEnabled: boolean;
  /** The whole month in the calendar, rather than the five days around the day. */
  monthEnabled: boolean;
  countdownEnabled: boolean;
  /** Off: the page asks for no reply at all. `rsvpOpen` only closes it. */
  rsvpEnabled: boolean;
  rsvpOpen: boolean;
  theme: InviteTheme;
  font: InviteFont;
  /** The face of names and headings, apart from `font`; "" follows it. */
  nameFont: InviteFont | "";
  /** Colour an uploaded logo like the names (its shape only), or show it as it is. */
  logoTint: boolean;
  metal: InviteMetal;
  status: InviteStatus;
  /** The thank-you page once it is over. */
  endedTitle: string;
  endedText: string;
  /** Photos on the thank-you page. */
  galleryEnabled: boolean;
  galleryTitle: string;
  /** Photos on the invitation itself (hidden while there are none). */
  inviteGalleryTitle: string;
  /** The welcome screen before the envelope. */
  splashTitle: string;
  splashText: string;
  /** Islamic touches: the verse in a cartouche, the blessing under a star. */
  verseEnabled: boolean;
  verseText: string;
  verseRef: string;
  blessingEnabled: boolean;
  blessingText: string;
  /** The general link's welcome: "دعوة خاصة · لحضور حفل زفاف", over the couple. */
  generalTitle: string;
  generalLine: string;
  /** The marriage-contract mark under the invitation text. */
  contractEnabled: boolean;
  contractCaption: string;
  /** The newlywed silhouette by the farewell. */
  coupleArtEnabled: boolean;
  /** "للتواصل": people guests can reach on WhatsApp. */
  contactEnabled: boolean;
  contactTitle: string;
  contactText: string;
  contacts: InviteContact[];
  /** The envelope, or a film in its place. */
  entrance: Opening;
  /** Backgrounds: the page's, and each section's own (invite-looks.ts). */
  looks: Looks<InviteTheme>;
  /** Its drawings, frames, own colours and the order of its sections (invite-style.ts). */
  style: InviteStyle;
  /** Every other phrase on the page (invite-texts.ts). */
  texts: InviteTexts;
};

export type InviteContact = { name: string; phone: string };

/** Who may see a photo: everyone, or one party's guests only. */
export type PhotoAudience = "all" | PartyKey;
export const PHOTO_AUDIENCES: PhotoAudience[] = ["all", "men", "women"];

export function isPhotoAudience(value: unknown): value is PhotoAudience {
  return value === "all" || value === "men" || value === "women";
}

/** What a link may see: the general link only "all"; a guest also their own parties'. */
export function audiencesFor(parties: PartyKey[] | null): PhotoAudience[] {
  return parties ? ["all", ...parties] : ["all"];
}

/** Where a photo appears: on the invitation, on the thank-you page, or both. */
export type PhotoPlacement = "invite" | "ended" | "both";
export const PHOTO_PLACEMENTS: PhotoPlacement[] = ["both", "invite", "ended"];

export function isPhotoPlacement(value: unknown): value is PhotoPlacement {
  return value === "invite" || value === "ended" || value === "both";
}

export type InvitePhoto = {
  id: string;
  width: number;
  height: number;
  caption: string;
  audience: PhotoAudience;
};

export type InviteGuest = {
  id: number;
  /** The invitation they are a guest of. */
  invite: string;
  slug: string;
  name: string;
  honorific: string;
  parties: Parties;
  seats: number;
  theme: InviteTheme | null;
  note: string;
};

export type InviteRsvp = {
  attending: boolean;
  men: number;
  women: number;
  message: string;
  name: string;
};

/** Quick picks for the occasion; anything else can be typed. */
export const OCCASIONS = ["حفل زفاف", "حفل خطوبة", "عقد قران"] as const;

export const DEFAULT_CONFIG: InviteConfig = {
  occasion: "حفل زفاف",
  groomName: "اسم العريس الكامل",
  groomShort: "العريس",
  brideDisplay: "العروس",
  groomFatherTitle: "السيد",
  groomFather: "والد العريس",
  groomFatherDeceased: false,
  brideFatherTitle: "السيد",
  brideFather: "والد العروس",
  brideFatherDeceased: false,
  deceasedLabel: "رحمه الله",
  opening: "بقلوبٍ يملؤها الفرح، وبمشاعر لا تسعها الكلمات",
  invitationLine: "يتشرّف {والد العريس} و{والد العروس} بدعوتكم لحضور {المناسبة} {اسم العريس} و{اسم العروس}",
  personalLine: "حضوركم يُتمّ فرحتنا، ويزيد ليلتنا بهجةً وجمالاً",
  notesTitle: "ملاحظة",
  closing: "دمتم ودامت أفراحكم عامرة بالمحبة",
  families: "عائلة العريس · عائلة العروس",
  shareMessage: "{اسم المدعو}، يسعدنا ويشرّفنا حضوركم {المناسبة} {اسم العريس} 🤍\nدعوتكم الخاصة هنا:\n{الرابط}",
  rules: [
    { icon: "child", title: "دعوة للكبار فقط", text: "حرصاً على راحتكم وهدوء الحفل، نعتذر عن اصطحاب الأطفال، ونقبّل وجناتهم عن بُعد." },
  ],
  events: {
    men: { enabled: true, title: "حفل الرجال", venue: "اسم الصالة", address: "المدينة، الحي", mapUrl: "", mapCoords: "", note: "" },
    women: { enabled: true, title: "حفل النساء", venue: "اسم الصالة", address: "المدينة، الحي", mapUrl: "", mapCoords: "", note: "" },
  },
  startsAt: "2027-09-10T20:00",
  utcOffset: "+03:00",
  hijriEnabled: true,
  monthEnabled: false,
  countdownEnabled: true,
  rsvpEnabled: true,
  rsvpOpen: true,
  theme: "ivory",
  font: "classic",
  nameFont: "",
  logoTint: true,
  metal: "gold",
  status: "auto",
  endedTitle: "تمّ الفرح",
  endedText: "شكراً لكل من شاركنا الفرح بحضوره ودعائه ومحبته",
  galleryEnabled: true,
  galleryTitle: "من ليلة الفرح",
  inviteGalleryTitle: "من أجمل لحظاتنا",
  splashTitle: "تمّت دعوتك",
  splashText: "بكل الحب، يسعدنا أن تشاركنا فرحتنا",
  verseEnabled: true,
  verseText: "وَمِنْ آيَاتِهِ أَنْ خَلَقَ لَكُم مِّنْ أَنفُسِكُمْ أَزْوَاجًا لِّتَسْكُنُوا إِلَيْهَا وَجَعَلَ بَيْنَكُم مَّوَدَّةً وَرَحْمَةً",
  verseRef: "سورة الروم · ٢١",
  blessingEnabled: true,
  blessingText: "بارك الله لهما وبارك عليهما وجمع بينهما في خير",
  generalTitle: "دعوة خاصة",
  generalLine: "لحضور {المناسبة}",
  contractEnabled: false,
  contractCaption: "على سُنّة الله ورسوله",
  coupleArtEnabled: true,
  contactEnabled: true,
  contactTitle: "للتواصل",
  contactText: "لأي سؤال أو مساعدة في الوصول، يسعدنا تواصلكم",
  contacts: [],
  entrance: { kind: "envelope", bg: "" },
  looks: sanitizeLooks(null, isInviteTheme),
  style: DEFAULT_STYLE,
  texts: DEFAULT_TEXTS,
};

/* ------------------------------------------------------------------ *
 *  Validation — the server's last word on anything the admin saves
 * ------------------------------------------------------------------ */

const text = (value: unknown, fallback: string, max = 300): string =>
  typeof value === "string" ? value.trim().slice(0, max) : fallback;
const flag = (value: unknown, fallback: boolean): boolean => (typeof value === "boolean" ? value : fallback);

const LOCAL_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const OFFSET = /^[+-](?:0\d|1[0-4]):[0-5]\d$/;

/** "+963 992 350 038" → "+963992350038"; anything that isn't 7–15 digits → "". */
export function cleanPhone(value: unknown): string {
  if (typeof value !== "string") return "";
  const digits = value.replace(/[^\d]/g, "");
  if (digits.length < 7 || digits.length > 15) return "";
  return `+${digits}`;
}

/** A WhatsApp chat link for a stored number. */
export const whatsappUrl = (phone: string) => `https://wa.me/${phone.replace(/[^\d]/g, "")}`;

export function isInviteTheme(value: unknown): value is InviteTheme {
  return typeof value === "string" && (INVITE_THEMES as readonly string[]).includes(value);
}

export function isInviteFont(value: unknown): value is InviteFont {
  return typeof value === "string" && (INVITE_FONTS as readonly string[]).includes(value);
}

export function isParties(value: unknown): value is Parties {
  return value === "men" || value === "women" || value === "both";
}

/** Only http(s) links reach the page, so a stored value can never be javascript:. */
export function safeUrl(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString().slice(0, 600) : "";
  } catch {
    return "";
  }
}

const COORDS = /^-?\d{1,2}(?:\.\d+)?,-?\d{1,3}(?:\.\d+)?$/;

/** "lat,lng" from a Google Maps link, or null when the link doesn't carry them. */
export function coordsFromMapUrl(url: string): string | null {
  let s = url;
  try {
    s = decodeURIComponent(url);
  } catch {
    /* use as is */
  }
  const patterns = [/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /\/place\/(-?\d+\.\d+),\s*(-?\d+\.\d+)/, /[?&](?:q|query|ll|destination)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/, /@(-?\d+\.\d+),(-?\d+\.\d+)/];
  for (const re of patterns) {
    const m = re.exec(s);
    if (m) return `${Number(m[1]).toFixed(6)},${Number(m[2]).toFixed(6)}`;
  }
  return null;
}

/** Google's keyless embed of one point, in Arabic. */
export const mapEmbedUrl = (coords: string) => `https://maps.google.com/maps?q=${coords}&z=14&hl=ar&output=embed`;

function sanitizeEvent(value: unknown, fallback: InviteEvent): InviteEvent {
  const v = (value && typeof value === "object" ? value : {}) as Partial<Record<keyof InviteEvent, unknown>>;
  return {
    enabled: flag(v.enabled, true),
    title: text(v.title, fallback.title, 60),
    venue: text(v.venue, fallback.venue, 120),
    address: text(v.address, fallback.address, 200),
    mapUrl: v.mapUrl === undefined ? fallback.mapUrl : safeUrl(v.mapUrl),
    mapCoords: typeof v.mapCoords === "string" && COORDS.test(v.mapCoords) ? v.mapCoords : "",
    note: text(v.note, fallback.note, 300),
  };
}

export function sanitizeConfig(input: unknown): InviteConfig {
  const v = (input && typeof input === "object" ? input : {}) as Partial<Record<keyof InviteConfig, unknown>>;
  const d = DEFAULT_CONFIG;
  const events = (v.events && typeof v.events === "object" ? v.events : {}) as Partial<Record<PartyKey, unknown>>;
  const rules = Array.isArray(v.rules)
    ? v.rules
        .slice(0, 6)
        .map((rule) => {
          const r = (rule && typeof rule === "object" ? rule : {}) as Partial<Record<keyof InviteRule, unknown>>;
          return {
            icon: (RULE_ICONS as readonly string[]).includes(String(r.icon)) ? (r.icon as RuleIcon) : "heart",
            title: text(r.title, "", 80),
            text: text(r.text, "", 240),
          };
        })
        .filter((rule) => rule.title || rule.text)
    : d.rules;

  return {
    occasion: text(v.occasion, d.occasion, 60),
    groomName: text(v.groomName, d.groomName, 80),
    groomShort: text(v.groomShort, d.groomShort, 40),
    brideDisplay: text(v.brideDisplay, d.brideDisplay, 40),
    groomFatherTitle: text(v.groomFatherTitle, d.groomFatherTitle, 30),
    groomFather: text(v.groomFather, d.groomFather, 80),
    groomFatherDeceased: flag(v.groomFatherDeceased, d.groomFatherDeceased),
    brideFatherTitle: text(v.brideFatherTitle, d.brideFatherTitle, 30),
    brideFather: text(v.brideFather, d.brideFather, 80),
    brideFatherDeceased: flag(v.brideFatherDeceased, d.brideFatherDeceased),
    deceasedLabel: text(v.deceasedLabel, d.deceasedLabel, 30),
    opening: text(v.opening, d.opening),
    invitationLine: text(v.invitationLine, d.invitationLine),
    personalLine: text(v.personalLine, d.personalLine),
    notesTitle: text(v.notesTitle, d.notesTitle, 40),
    closing: text(v.closing, d.closing),
    families: text(v.families, d.families, 120),
    shareMessage: text(v.shareMessage, d.shareMessage, 500),
    rules,
    events: { men: sanitizeEvent(events.men, d.events.men), women: sanitizeEvent(events.women, d.events.women) },
    startsAt: typeof v.startsAt === "string" && (LOCAL_TIME.test(v.startsAt) || v.startsAt === "") ? v.startsAt : d.startsAt,
    utcOffset: typeof v.utcOffset === "string" && OFFSET.test(v.utcOffset) ? v.utcOffset : d.utcOffset,
    hijriEnabled: flag(v.hijriEnabled, d.hijriEnabled),
    monthEnabled: flag(v.monthEnabled, d.monthEnabled),
    countdownEnabled: flag(v.countdownEnabled, d.countdownEnabled),
    rsvpEnabled: flag(v.rsvpEnabled, d.rsvpEnabled),
    rsvpOpen: flag(v.rsvpOpen, d.rsvpOpen),
    theme: isInviteTheme(v.theme) ? v.theme : d.theme,
    font: isInviteFont(v.font) ? v.font : d.font,
    nameFont: isInviteFont(v.nameFont) ? v.nameFont : "",
    logoTint: flag(v.logoTint, d.logoTint),
    metal: isInviteMetal(v.metal) ? v.metal : d.metal,
    status: (INVITE_STATUSES as readonly string[]).includes(String(v.status)) ? (v.status as InviteStatus) : d.status,
    endedTitle: text(v.endedTitle, d.endedTitle, 80),
    endedText: text(v.endedText, d.endedText),
    galleryEnabled: flag(v.galleryEnabled, d.galleryEnabled),
    galleryTitle: text(v.galleryTitle, d.galleryTitle, 60),
    inviteGalleryTitle: text(v.inviteGalleryTitle, d.inviteGalleryTitle, 60),
    splashTitle: text(v.splashTitle, d.splashTitle, 60),
    splashText: text(v.splashText, d.splashText, 200),
    verseEnabled: flag(v.verseEnabled, d.verseEnabled),
    verseText: text(v.verseText, d.verseText, 400),
    verseRef: text(v.verseRef, d.verseRef, 60),
    blessingEnabled: flag(v.blessingEnabled, d.blessingEnabled),
    blessingText: text(v.blessingText, d.blessingText, 200),
    generalTitle: text(v.generalTitle, d.generalTitle, 60),
    generalLine: text(v.generalLine, d.generalLine, 80),
    contractEnabled: flag(v.contractEnabled, d.contractEnabled),
    contractCaption: text(v.contractCaption, d.contractCaption, 80),
    coupleArtEnabled: flag(v.coupleArtEnabled, d.coupleArtEnabled),
    contactEnabled: flag(v.contactEnabled, d.contactEnabled),
    contactTitle: text(v.contactTitle, d.contactTitle, 40),
    contactText: text(v.contactText, d.contactText, 200),
    contacts: Array.isArray(v.contacts)
      ? v.contacts
          .slice(0, 4)
          .map((c) => {
            const r = (c && typeof c === "object" ? c : {}) as { name?: unknown; phone?: unknown };
            return { name: text(r.name, "", 40), phone: cleanPhone(r.phone) };
          })
          .filter((c) => c.phone)
      : d.contacts,
    entrance: sanitizeOpening(v.entrance),
    looks: sanitizeLooks(v.looks, isInviteTheme),
    style: sanitizeStyle(v.style),
    texts: sanitizeTexts(v.texts),
  };
}

/** Personal links: lowercase Latin, digits and dashes, e.g. "haifa" or "abu-omar". */
export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
export const GENERAL_SLUG = "general";
const RESERVED = new Set([GENERAL_SLUG, "iv-guest-link-0", "api", "admin", "edit", "dashboard", "login", "invite", "p", "og", "favicon", "robots", "sitemap"]);

export function isGuestSlug(value: unknown): value is string {
  return typeof value === "string" && SLUG_PATTERN.test(value) && !RESERVED.has(value);
}

export function partiesOf(parties: Parties): PartyKey[] {
  return parties === "both" ? PARTY_KEYS : [parties];
}

/** The parties this invitation has a place for: switched on, and not left entirely blank. */
export function openParties(config: InviteConfig): PartyKey[] {
  return PARTY_KEYS.filter((key) => {
    const e = config.events[key];
    return e.enabled && Boolean(e.title || e.venue || e.address || e.mapUrl || e.note);
  });
}

/**
 * The parties a link shows: the guest's own, or all of them on the general
 * link. A guest of a party that was since removed sees what remains, never
 * an invitation with no place on it.
 */
export function shownParties(config: InviteConfig, parties: Parties = "both"): PartyKey[] {
  const open = openParties(config);
  const own = open.filter((key) => partiesOf(parties).includes(key));
  return own.length ? own : open;
}

/* ------------------------------------------------------------------ *
 *  Time — venue wall-clock in, absolute instants out
 * ------------------------------------------------------------------ */

/** The absolute moment the parties start, or null while the time is unset. */
export function startInstant(startsAt: string, utcOffset: string): Date | null {
  if (!LOCAL_TIME.test(startsAt)) return null;
  const date = new Date(`${startsAt}:00${utcOffset}`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** The venue's wall-clock time as a Date in UTC, so formatting with timeZone UTC shows it unchanged. */
function wallClock(startsAt: string): Date | null {
  if (!LOCAL_TIME.test(startsAt)) return null;
  const [day, time] = startsAt.split("T");
  const [y, m, d] = day.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, d, hh, mm));
}

const fmt = (options: Intl.DateTimeFormatOptions, calendar = "") =>
  new Intl.DateTimeFormat(`ar-SY${calendar}`, { timeZone: "UTC", ...options });

export type EventDate = {
  weekday: string;
  day: string;
  month: string;
  year: string;
  hijri: string;
  time: string;
  dayKey: string;
};

/** Everything the page shows about when an event happens, in Syrian Arabic. */
export function describeDate(startsAt: string): EventDate | null {
  const date = wallClock(startsAt);
  if (!date) return null;
  const hour = date.getUTCHours();
  const period = hour < 12 ? "صباحاً" : hour < 15 ? "ظهراً" : hour < 18 ? "عصراً" : "مساءً";
  const clock = fmt({ hour: "numeric", minute: "2-digit", hour12: true })
    .formatToParts(date)
    .filter((part) => part.type === "hour" || part.type === "minute" || part.type === "literal")
    .map((part) => part.value)
    .join("")
    .trim();
  let hijri = "";
  try {
    hijri = fmt({ day: "numeric", month: "long", year: "numeric" }, "-u-ca-islamic-umalqura").format(date);
  } catch {
    hijri = "";
  }
  return {
    weekday: fmt({ weekday: "long" }).format(date),
    day: fmt({ day: "numeric" }).format(date),
    month: fmt({ month: "long" }).format(date),
    year: fmt({ year: "numeric" }).format(date),
    hijri,
    time: `${clock} ${period}`,
    dayKey: startsAt.slice(0, 10),
  };
}

/** Arabic-Indic digits, as the rest of the page shows numbers. */
export function arabicDigits(value: number | string): string {
  return String(value).replace(/\d/g, (digit) => "٠١٢٣٤٥٦٧٨٩"[Number(digit)]);
}

/** "شخص واحد", "شخصان", "٣ أشخاص", "١٢ شخصاً" — Arabic counting agreement. */
export function people(n: number): string {
  if (n === 1) return "شخص واحد";
  if (n === 2) return "شخصان";
  return `${arabicDigits(n)} ${n >= 3 && n <= 10 ? "أشخاص" : "شخصاً"}`;
}

/*
 * Tokens: words in braces that any phrase may use, filled with the
 * invitation's own details. The admin offers them as buttons and writes the
 * Arabic form; the English one (what older texts were saved with) means the same.
 */
export const TOKENS = [
  { key: "occasion", ar: "المناسبة" },
  { key: "groom", ar: "اسم العريس" },
  { key: "bride", ar: "اسم العروس" },
  { key: "groomFather", ar: "والد العريس" },
  { key: "brideFather", ar: "والد العروس" },
  { key: "groomFull", ar: "الاسم الكامل للعريس" },
  { key: "families", ar: "العائلتان" },
  { key: "date", ar: "التاريخ" },
  { key: "name", ar: "اسم المدعو" },
  { key: "link", ar: "الرابط" },
  { key: "site", ar: "عنوان الدعوة" },
] as const;
export type TokenKey = (typeof TOKENS)[number]["key"];

/** Shown in the names' own face when they come up inside a sentence. */
export const NAME_TOKENS: readonly TokenKey[] = ["groom", "bride", "groomFather", "brideFather", "groomFull"];

const TOKEN_BY_NAME = new Map<string, TokenKey>(TOKENS.flatMap((t) => [[t.key.toLowerCase(), t.key], [t.ar, t.key]] as const));

export type TemplatePart = string | { key: TokenKey } | { unknown: string };

/** A phrase cut at its tokens, so names can be styled and mistakes pointed out. */
export function splitTemplate(line: string): TemplatePart[] {
  return line
    .split(/(\{[^{}]*\})/)
    .filter(Boolean)
    .map((part) => {
      if (!/^\{[^{}]*\}$/.test(part)) return part;
      const name = part.slice(1, -1).trim().replace(/\s+/g, " ");
      const key = TOKEN_BY_NAME.get(name.toLowerCase());
      return key ? { key } : { unknown: part };
    });
}

/** The same phrase with every token in its Arabic form, for the admin's fields. */
export const arabicTokens = (line: string) =>
  splitTemplate(line)
    .map((part) => (typeof part === "string" ? part : "key" in part ? `{${TOKENS.find((t) => t.key === part.key)!.ar}}` : part.unknown))
    .join("");

/** A father as the invitation names him: title, name, and "رحمه الله" after it if deceased. */
export function fatherParts(config: InviteConfig, who: "groom" | "bride"): { title: string; name: string; after: string } {
  const groom = who === "groom";
  const deceased = groom ? config.groomFatherDeceased : config.brideFatherDeceased;
  return {
    title: groom ? config.groomFatherTitle : config.brideFatherTitle,
    name: groom ? config.groomFather : config.brideFather,
    after: deceased ? config.deceasedLabel : "",
  };
}

/** What each token stands for on one link: the invitation's details, plus the guest's. */
export type TokenExtras = { name?: string; link?: string; site?: string };

export function tokenValue(key: TokenKey, config: InviteConfig, extras: TokenExtras = {}): string {
  const father = (who: "groom" | "bride") => {
    const f = fatherParts(config, who);
    return [f.title, f.name, f.after].filter(Boolean).join(" ");
  };
  switch (key) {
    case "occasion":
      return config.occasion;
    case "groom":
      return config.groomShort;
    case "groomFull":
      return config.groomName;
    case "bride":
      return config.brideDisplay;
    case "groomFather":
      return father("groom");
    case "brideFather":
      return father("bride");
    case "families":
      return config.families;
    case "date": {
      const date = describeDate(config.startsAt);
      return date ? `${date.weekday} ${date.day} ${date.month}` : "";
    }
    default:
      return extras[key] ?? "";
  }
}

/** A phrase with its tokens filled in, as plain text. A token nobody knows leaves nothing behind. */
export function fillTemplate(line: string, config: InviteConfig, extras: TokenExtras = {}): string {
  return splitTemplate(line)
    .map((part) => (typeof part === "string" ? part : "key" in part ? tokenValue(part.key, config, extras) : ""))
    .join("");
}

/** Who the page greets: "الآنسة هيفاء", or nothing on the general link. */
export function addressee(guest: Pick<InviteGuest, "honorific" | "name"> | null): string {
  if (!guest) return "";
  return [guest.honorific, guest.name].filter(Boolean).join(" ");
}

/**
 * Whether the invitation has given way to the thank-you page: forced from the
 * admin, or — on "auto" — once the day itself is over (midnight, venue time).
 */
export function isEnded(config: Pick<InviteConfig, "status" | "startsAt" | "utcOffset">, now = new Date()): boolean {
  if (config.status !== "auto") return config.status === "ended";
  if (!LOCAL_TIME.test(config.startsAt)) return false;
  const end = new Date(`${config.startsAt.slice(0, 10)}T23:59:59${config.utcOffset}`);
  return !Number.isNaN(end.getTime()) && now > end;
}

/** Replies stay open until the admin closes them or the day is over. */
export function rsvpClosed(config: InviteConfig, now = new Date()): boolean {
  return !config.rsvpEnabled || !config.rsvpOpen || isEnded(config, now);
}
