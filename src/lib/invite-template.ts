import { isInviteTheme, isParties, type InviteGuest, type InviteTheme, type Parties } from "@/lib/invite";

/*
 * One drawn page for every guest who would see the same one. Next.js draws an
 * invitation for a guest called NAME_MARK at the link TEMPLATE_SLUG, and the
 * Worker puts each guest's own name, link and reply in place of the marks
 * (invite-edge.ts). What changes more than words, the party they are invited
 * to, a look of their own, a note, is drawn apart: those are a TemplateGuest.
 *
 * Only the Worker may ask for such a page: the request is signed.
 */

/** A link nobody can have: the marks must never meet a real guest's. */
export const TEMPLATE_SLUG = "iv-guest-link-0";
const NAME_MARK = "ivGuestName0";
/** Stands for the guest's earlier reply, as JSON text; "" when they have none. */
export const REPLY_MARK = "ivGuestReply0";
/** Inside the page's scripts the same words are written differently, so they get a mark of their own. */
const inScript = (mark: string) => `${mark.slice(0, -1)}1`;

export const TEMPLATE_HEADER = "x-iv-template";

export type TemplateGuest = { parties: Parties; theme: InviteTheme | null; note: string };

const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
const utf8 = (text: string) => new TextEncoder().encode(text);

const hmacKey = (secret: string, use: "sign" | "verify") =>
  crypto.subtle.importKey("raw", utf8(`invite-template:${secret}`), { name: "HMAC", hash: "SHA-256" }, false, [use]);

export async function signTemplate(secret: string, guest: TemplateGuest): Promise<string> {
  const payload = encodeURIComponent(JSON.stringify([guest.parties, guest.theme, guest.note]));
  return `${hex(await crypto.subtle.sign("HMAC", await hmacKey(secret, "sign"), utf8(payload)))}.${payload}`;
}

/** The stand-in guest a signed request asks for, or null for anybody else's. */
export async function templateGuest(secret: string | undefined, header: string | null, invite: string): Promise<InviteGuest | null> {
  const [, signature, payload] = /^([0-9a-f]{64})\.(.+)$/.exec(header ?? "") ?? [];
  if (!secret || !signature) return null;
  const bytes = Uint8Array.from(signature.match(/../g)!, (pair) => parseInt(pair, 16));
  if (!(await crypto.subtle.verify("HMAC", await hmacKey(secret, "verify"), bytes, utf8(payload)))) return null;
  const [parties, theme, note] = JSON.parse(decodeURIComponent(payload)) as unknown[];
  return {
    id: 0,
    invite,
    slug: TEMPLATE_SLUG,
    name: NAME_MARK,
    honorific: "",
    parties: isParties(parties) ? parties : "both",
    seats: 1,
    theme: isInviteTheme(theme) ? theme : null,
    note: typeof note === "string" ? note : "",
  };
}

const SCRIPT = /<script\b[^>]*>[\s\S]*?<\/script>/g;
const FLIGHT = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;

/**
 * Readies a drawn page for filling in. Null when a mark was cut in two where
 * the page's data was split into pieces: such a page can't be shared.
 */
export function prepareTemplate(html: string): string | null {
  const scripts = html.match(SCRIPT)?.join("") ?? "";
  const data = Array.from(scripts.matchAll(FLIGHT), (match) => match[1]).join("");
  const count = (text: string, mark: string) => text.split(mark).length - 1;
  for (const mark of [TEMPLATE_SLUG, NAME_MARK, REPLY_MARK]) if (count(scripts, mark) !== count(data, mark)) return null;
  return html.replace(SCRIPT, (script) => script.replaceAll(NAME_MARK, inScript(NAME_MARK)).replaceAll(REPLY_MARK, inScript(REPLY_MARK)));
}

const HTML: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#x27;" };
const inHtml = (text: string) => text.replace(/[&<>"']/g, (c) => HTML[c]);

/** As Next.js writes a string in its data: JSON inside a JavaScript string, with nothing HTML could read. */
const json = (text: string) => JSON.stringify(text).slice(1, -1);
const inData = (text: string) => json(json(text)).replace(/[&<>\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);

/** The page as one guest gets it. `reply` is JSON text, or "". */
export function fillTemplateFor(page: string, guest: { name: string; slug: string; reply: string }): string {
  return page
    .replaceAll(TEMPLATE_SLUG, () => guest.slug)
    .replaceAll(inScript(REPLY_MARK), () => inData(guest.reply))
    .replaceAll(inScript(NAME_MARK), () => inData(guest.name))
    .replaceAll(NAME_MARK, () => inHtml(guest.name));
}
