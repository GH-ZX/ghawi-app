import { addressee, DEFAULT_CONFIG, GENERAL_SLUG, isEnded, isGuestSlug, type InviteConfig } from "@/lib/invite";
import { linkPictures, toGuest, type GuestRow } from "@/lib/invite-data";
import { INVITE_DOMAINS, INVITE_ID, INVITE_ROOT, inviteUrl, MAIN_INVITE } from "@/lib/invite-domains";
import { calendarFile, countOpen, linkPicture, logoFile, mediaFile, photoFile, PNG, saveReply, songFile, tabIcon } from "@/lib/invite-public";
import { fillTemplateFor, prepareTemplate, signTemplate, TEMPLATE_HEADER, TEMPLATE_SLUG, type TemplateGuest } from "@/lib/invite-template";

/*
 * Guests are answered here, in the Worker, without Next.js.
 *
 * Cloudflare's free plan allows a request 10 ms of work. Drawing an invitation
 * with Next.js takes four times that, so a few guests at once used to stop the
 * site. Now each page is drawn once and kept (R2, and the edge cache before
 * it), and a visit is a couple of D1 reads and the guest's name put in its
 * place (invite-template.ts).
 *
 * A kept page carries a stamp of everything it was drawn from: the deploy, the
 * invitation's saved data and photos, and whether the day is over. Any change
 * gives another stamp, so an edit shows on the next visit with nothing to
 * purge. Drawing runs as a request of its own (WORKER_SELF_REFERENCE); if it
 * fails, the guest gets the page as it was before the edit, or a line that
 * opens again by itself. The link picture is kept the same way.
 */

export type EdgeEnv = {
  CONTACT_DB?: D1Database;
  INVITE_PHOTOS?: R2Bucket;
  ADMIN_SESSION_SECRET?: string;
  CF_VERSION_METADATA?: { id?: string };
  WORKER_SELF_REFERENCE?: { fetch(request: Request): Promise<Response> };
};
type Waits = { waitUntil(promise: Promise<unknown>): void };

const SECURITY = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};
const FRESH = "private, no-cache, no-store, max-age=0, must-revalidate";

/** The headers next.config.ts gives every response. */
function secured(response: Response): Response {
  for (const [name, value] of Object.entries(SECURITY)) if (!response.headers.has(name)) response.headers.set(name, value);
  return response;
}

/** The answer to a guest's request, or null for Next.js to give it. */
export async function answerGuest(request: Request, env: EdgeEnv, ctx: Waits): Promise<Response | null> {
  const url = new URL(request.url);
  try {
    const file = await answerFile(request, url, env);
    if (file) return secured(file);
    const link = request.method === "GET" || request.method === "HEAD" ? pageLink(request, url) : null;
    const page = link ? await answerPage(link, env, ctx) : null;
    return page ? secured(page) : null;
  } catch (error) {
    console.error("invite-edge", url.pathname, error);
    // Next.js can still answer, but not a request whose body has been read.
    return request.method === "POST" ? Response.json({ error: "failed" }, { status: 500 }) : null;
  }
}

/* ------------------------------------------------------------------ *
 *  What the page asks for
 * ------------------------------------------------------------------ */

async function answerFile(request: Request, url: URL, env: EdgeEnv): Promise<Response | null> {
  const db = env.CONTACT_DB;
  const bucket = env.INVITE_PHOTOS;
  if (!db || !bucket) return null;
  const path = url.pathname;
  if (request.method === "POST") {
    if (path === "/api/invite/open") return countOpen(db, request);
    if (path === "/api/invite/rsvp") return saveReply(db, request);
    return null;
  }
  if (request.method !== "GET") return null;
  if (path === "/api/invite/logo") return logoFile(db, url);
  if (path === "/api/invite/song") return songFile(db, bucket, request);
  if (path === "/api/invite/ics") return calendarFile(db, url);
  if (path.startsWith("/api/invite/media/")) return mediaFile(bucket, path.slice("/api/invite/media/".length), request);
  const photo = /^\/api\/invite\/photo\/([^/]+)$/.exec(path)?.[1];
  // Whoever edits the invitation sees every photo of it; who that is, Next.js knows.
  if (photo) return signedIn(request) ? null : photoFile(db, bucket, photo, url);
  const [, invite, image] = /^\/invite\/([a-z0-9-]+)\/(tab\.svg|og\.png)$/.exec(path) ?? [];
  if (!invite) return null;
  if (image === "tab.svg") return tabIcon(db, invite);
  const picture = await linkPicture(db, bucket, invite);
  if (!picture || picture.ready || !env.WORKER_SELF_REFERENCE) return picture?.ready ?? null;
  // Drawing one is the heaviest thing here (half a second). If it fails, the picture from before the change stands in.
  const drawn = await askNext(env.WORKER_SELF_REFERENCE, url.href, "plain").catch(() => null);
  if (drawn?.ok) return new Response(drawn.body, drawn);
  const earlier = (await bucket.list({ prefix: linkPictures(invite) })).objects[0];
  const kept = earlier ? await bucket.get(earlier.key) : null;
  return kept ? new Response(kept.body, { headers: { ...PNG, "Cache-Control": "no-store" } }) : drawn;
}

/** Next.js, asked by the Worker itself. As WhatsApp would: it then puts the title and the picture in the page's head, where link previews look. */
const askNext = (self: NonNullable<EdgeEnv["WORKER_SELF_REFERENCE"]>, address: string, header: string) =>
  self.fetch(new Request(address, { headers: { [TEMPLATE_HEADER]: header, "User-Agent": "WhatsApp/2", Accept: "text/html,image/png" } }));

const signedIn = (request: Request) => /(?:^|;\s*)ghawi_/.test(request.headers.get("cookie") ?? "");

/* ------------------------------------------------------------------ *
 *  The page
 * ------------------------------------------------------------------ */

/** Whose page an address is: an invitation's general link, a guest's, or the dashboard before signing in. */
type PageLink = { invite: string; slug: string; base: string } | "dashboard";

/** The same addresses next.config.ts rewrites. */
function pageLink(request: Request, url: URL): PageLink | null {
  // The editor's previews, and Next.js's own requests for a page's data.
  if (url.searchParams.has("preview") || request.headers.has("rsc") || request.headers.has("next-router-prefetch")) return null;
  const host = Object.keys(INVITE_DOMAINS).find((id) => url.hostname === `${INVITE_DOMAINS[id]}.${INVITE_ROOT}`);
  if (!host) return null;
  if (host === MAIN_INVITE && url.pathname === "/dashboard") return signedIn(request) ? null : "dashboard";
  const other = host === MAIN_INVITE ? /^\/p\/([a-z0-9-]+)(?=\/|$)/.exec(url.pathname) : null;
  const base = other ? other[0] : "";
  const slug = url.pathname.slice(base.length).replace(/^\//, "");
  if (other && !INVITE_ID.test(other[1])) return null;
  if (slug ? !isGuestSlug(slug) : other && url.pathname !== base) return null;
  return { invite: other ? other[1] : host, slug: slug || GENERAL_SLUG, base: `${url.origin}${base}` };
}

type State = { known: number; status: string | null; startsAt: string | null; utcOffset: string | null; data: string | null; photos: string | null };

/** Everything an invitation's pages are drawn from, as one line that changes when any of it does. */
const loadState = (db: D1Database, invite: string) =>
  db
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM invites WHERE id = ?1) AS known,
              json_extract(c.value, '$.status') AS status, json_extract(c.value, '$.startsAt') AS startsAt, json_extract(c.value, '$.utcOffset') AS utcOffset,
              (SELECT group_concat(key || updated_at, '|') FROM (SELECT key, updated_at FROM invite_data WHERE invite = ?1 ORDER BY key)) AS data,
              (SELECT group_concat(id || placement || audience || width || 'x' || height || caption, '|')
               FROM (SELECT * FROM invite_photos WHERE invite = ?1 ORDER BY sort, created_at)) AS photos
       FROM (SELECT 1) LEFT JOIN invite_data c ON c.invite = ?1 AND c.key = 'config'`,
    )
    .bind(invite)
    .first<State>();

const loadVisitor = (db: D1Database, slug: string) =>
  db
    .prepare(
      `SELECT g.id, g.invite, g.slug, g.name, g.honorific, g.parties, g.seats, g.theme, g.note, r.attending, r.message
       FROM invite_guests g LEFT JOIN invite_rsvps r ON r.guest_id = g.id WHERE g.slug = ?1`,
    )
    .bind(slug)
    .first<GuestRow & { attending: number | null; message: string | null }>();

async function answerPage(link: PageLink, env: EdgeEnv, ctx: Waits): Promise<Response | null> {
  const { CONTACT_DB: db, INVITE_PHOTOS: bucket, ADMIN_SESSION_SECRET: secret, WORKER_SELF_REFERENCE: self } = env;
  const deploy = env.CF_VERSION_METADATA?.id;
  if (!db || !bucket || !secret || !self || !deploy) return null;
  const draw = { bucket, self, deploy, ctx };

  if (link === "dashboard") return keptPage(draw, { name: "-/dashboard", stamp: "", address: `${inviteUrl(MAIN_INVITE)}/dashboard`, header: "plain" });

  const general = link.slug === GENERAL_SLUG;
  const [state, visitor] = await Promise.all([loadState(db, link.invite), general ? null : loadVisitor(db, link.slug)]);
  if (!state) return null;
  if (visitor && visitor.invite !== link.invite) {
    // A guest's link opened at another invitation's address answers where it belongs.
    return new Response(null, { status: 307, headers: { Location: inviteUrl(visitor.invite, visitor.slug), "Cache-Control": "no-store" } });
  }
  if (!state.known || (!general && !visitor)) {
    return keptPage(draw, { name: "-/missing", stamp: "", address: `${link.base}/${TEMPLATE_SLUG}`, header: "plain", status: 404 });
  }

  const day: Pick<InviteConfig, "status" | "startsAt" | "utcOffset"> = {
    status: (state.status as InviteConfig["status"] | null) ?? DEFAULT_CONFIG.status,
    startsAt: state.startsAt ?? DEFAULT_CONFIG.startsAt,
    utcOffset: state.utcOffset ?? DEFAULT_CONFIG.utcOffset,
  };
  const stamp = [state.data, state.photos, isEnded(day)].join("\n");
  if (!visitor) return keptPage(draw, { name: `${link.invite}/general`, stamp, address: link.base || "/", header: "plain" });

  const guest = toGuest(visitor);
  const name = addressee(guest);
  // Neither happens from the dashboard; Next.js draws the page as it always did.
  if (!name || name.startsWith("$")) return null;
  const template: TemplateGuest = { parties: guest.parties, theme: guest.theme, note: guest.note };
  const own = guest.note ? `-${(await digest(guest.note)).slice(0, 16)}` : "";
  const reply = visitor.attending === null ? "" : JSON.stringify({ attending: visitor.attending === 1, message: visitor.message ?? "" });
  return keptPage(draw, {
    name: `${link.invite}/${guest.parties}-${guest.theme ?? "own"}${own}`,
    stamp,
    address: `${link.base}/${TEMPLATE_SLUG}`,
    header: await signTemplate(secret, template),
    fill: (page) => fillTemplateFor(page, { name, slug: guest.slug, reply }),
  });
}

async function digest(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

/* ------------------------------------------------------------------ *
 *  Keeping pages
 * ------------------------------------------------------------------ */

type Draw = { bucket: R2Bucket; self: NonNullable<EdgeEnv["WORKER_SELF_REFERENCE"]>; deploy: string; ctx: Waits };
type Wanted = {
  /** Its place among the kept pages. */
  name: string;
  /** What it is drawn from, besides the deploy. */
  stamp: string;
  /** Where Next.js draws it, and the header it is asked with. */
  address: string;
  header: string;
  status?: number;
  fill?: (page: string) => string;
};

const KEPT_HEADERS = ["content-type", "link", "x-robots-tag"];
/** Long enough for a page to be drawn: others who want the same one wait for it. */
const DRAWING_MS = 4000;
const LOOK_AGAIN_MS = 250;
const EDGE_SECONDS = 60 * 60 * 24;

/** What this isolate is drawing now, and since when. */
const drawing = new Map<string, number>();

const edgeCache = () => (caches as unknown as { default: Cache }).default;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function keptPage(draw: Draw, wanted: Wanted): Promise<Response | null> {
  const { bucket, deploy, ctx } = draw;
  const place = `pages/${wanted.name}.html`;
  const stamp = await digest(`${deploy}\n${wanted.stamp}`);
  const near = new Request(`https://${INVITE_ROOT}/__invite/${wanted.name}?s=${stamp}`);
  const respond = (text: string) => pageResponse(text, wanted);

  const cached = await edgeCache().match(near);
  if (cached) return respond(await cached.text());
  const keep = (text: string) =>
    ctx.waitUntil(edgeCache().put(near, new Response(text, { headers: { "Cache-Control": `public, s-maxage=${EDGE_SECONDS}` } })));

  let kept = await bucket.get(place);
  const waitUntil = Date.now() + DRAWING_MS;
  for (;;) {
    if (kept?.customMetadata?.stamp === stamp) {
      const text = await kept.text();
      keep(text);
      return respond(text);
    }
    const since = drawing.get(place);
    if (!since || Date.now() - since > DRAWING_MS || Date.now() > waitUntil) break;
    await pause(LOOK_AGAIN_MS);
    kept = await bucket.get(place);
  }

  drawing.set(place, Date.now());
  try {
    const text = await drawPage(draw, wanted);
    if (text === "unusable") return null;
    if (text) {
      await bucket.put(place, text, { customMetadata: { stamp, deploy } });
      keep(text);
      return respond(text);
    }
  } finally {
    drawing.delete(place);
  }
  // It couldn't be drawn just now. The copy from before the edit will do, unless
  // it is from an earlier deploy: that one's scripts are gone.
  if (kept?.customMetadata?.deploy === deploy) return respond(await kept.text());
  return new Response(SHORTLY, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "2" } });
}

/** A page from Next.js: a line of headers, then its HTML. Null when it failed, "unusable" when it can't be shared. */
async function drawPage({ self }: Draw, wanted: Wanted): Promise<string | null | "unusable"> {
  try {
    const response = await askNext(self, wanted.address, wanted.header);
    if (response.status !== (wanted.status ?? 200) || !response.headers.get("content-type")?.includes("text/html")) return null;
    const page = prepareTemplate(await response.text());
    if (!page) return "unusable";
    return `${JSON.stringify(KEPT_HEADERS.flatMap((name) => (response.headers.has(name) ? [[name, response.headers.get(name)]] : [])))}\n${page}`;
  } catch {
    return null;
  }
}

function pageResponse(kept: string, { fill, status = 200 }: Wanted): Response {
  const line = kept.indexOf("\n");
  const page = kept.slice(line + 1);
  const headers = new Headers(JSON.parse(kept.slice(0, line)) as [string, string][]);
  headers.set("Cache-Control", FRESH);
  return new Response(fill ? fill(page) : page, { status, headers });
}

/** Shown for a moment when a page can be neither drawn nor found: it opens again by itself. */
const SHORTLY = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="2"><title>لحظة واحدة</title><style>html,body{height:100%;margin:0}body{display:grid;place-items:center;background:#faf6ec;color:#7a1f2b;font:500 1.25rem/1.9 "Noto Naskh Arabic","Geeza Pro",serif;text-align:center;padding:0 1.5rem;box-sizing:border-box}</style></head><body><p>لحظة واحدة، نفتح لكم الدعوة…</p></body></html>`;
