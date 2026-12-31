import {
  fillTemplate,
  GENERAL_SLUG,
  isGuestSlug,
  openParties,
  partiesOf,
  rsvpClosed,
  shownParties,
  startInstant,
  THEME_SWATCHES,
  type PartyKey,
} from "@/lib/invite";
import { imageVersions, inviteExists, linkPictures, loadConfig, loadGuest, loadSong, mediaKey, photoKey, readData, songKey } from "@/lib/invite-data";
import { inviteUrl, isInviteId } from "@/lib/invite-domains";
import { isUpload } from "@/lib/invite-looks";
import { logoSrc, parseLogo, pictureVersion, ringsMark, svgSrc, tintLogo } from "@/lib/invite-mark";
import { clientIp, minutesAgo } from "@/lib/request";

/*
 * What an invitation's page asks for besides itself: the visit count, the
 * reply, the logo, the song, the photos, the calendar file, the tab icon and
 * the link picture. Each is a few reads and a Response, with no Next.js in it:
 * worker.ts answers them directly (invite-edge.ts), and the routes under
 * src/app call the same functions for `next dev`.
 */

const NO_STORE = { "Cache-Control": "no-store" };
const FOREVER = "public, max-age=31536000, immutable";
/** An SVG opened on its own must not run anything. */
const INERT = { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox", "X-Content-Type-Options": "nosniff" };

const notFound = (text = "Not found") => new Response(text, { status: 404, headers: NO_STORE });
const fail = (error: string, status = 400) => Response.json({ error }, { status, headers: NO_STORE });
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/**
 * A guest opened their link: the page sends one beacon per browser session.
 * Bots that only fetch link previews run no script, so they never count.
 */
export async function countOpen(db: D1Database | null, request: Request): Promise<Response> {
  const done = new Response(null, { status: 204 });
  const slug = await request.json().then((body) => (body as { slug?: unknown } | null)?.slug, () => null);
  if (!db || !isGuestSlug(slug)) return done;
  await db
    .prepare(
      `UPDATE invite_guests
       SET open_count = open_count + 1, last_open = ?2, first_open = COALESCE(first_open, ?2)
       WHERE slug = ?1`,
    )
    .bind(slug, new Date().toISOString())
    .run()
    .catch(() => null); // counting is best-effort
  return done;
}

/** General-link replies per IP per hour, on each invitation. */
const GENERAL_LIMIT = 8;

type ReplyBody = {
  /** Which invitation, for the general link; a guest's own link says it by itself. */
  invite?: unknown;
  slug?: unknown;
  name?: unknown;
  attending?: unknown;
  message?: unknown;
};

/**
 * A reply to the invitation. Named guests have one reply, which they can
 * change until the deadline; the general link records a new one each time.
 */
export async function saveReply(db: D1Database | null, request: Request): Promise<Response> {
  let body: ReplyBody;
  try {
    body = ((await request.json()) as ReplyBody | null) ?? {};
  } catch {
    return fail("invalid_json");
  }

  if (!db) return fail("no_database", 503);

  const slug = body.slug;
  const isGeneral = slug === GENERAL_SLUG;
  if (!isGeneral && !isGuestSlug(slug)) return fail("unknown_invite", 404);
  const guest = isGeneral ? null : await loadGuest(db, slug as string);
  if (!isGeneral && !guest) return fail("unknown_invite", 404);
  const invite = guest?.invite ?? (typeof body.invite === "string" ? body.invite : "");
  if (!(await inviteExists(db, invite))) return fail("unknown_invite", 404);

  const config = await loadConfig(db, invite);
  if (rsvpClosed(config)) return fail("closed", 403);

  const attending = body.attending === true;
  const allowed = shownParties(config, guest?.parties);
  // Yes or no only: a yes marks each party the invitation covers.
  const men = attending && allowed.includes("men") ? 1 : 0;
  const women = attending && allowed.includes("women") ? 1 : 0;

  const name = guest ? [guest.honorific, guest.name].filter(Boolean).join(" ") : typeof body.name === "string" ? body.name.trim().slice(0, 80) : "";
  if (!name) return fail("need_name");
  // The greeting is only offered to those who can't come.
  const message = !attending && typeof body.message === "string" ? body.message.trim().slice(0, 400) : "";
  const ip = clientIp(request);
  const now = new Date().toISOString();

  try {
    if (guest) {
      await db
        .prepare(
          `INSERT INTO invite_rsvps (guest_id, name, attending, men, women, message, ip, created_at, updated_at, invite)
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8, ?9)
           ON CONFLICT(guest_id) DO UPDATE SET
             name = excluded.name, attending = excluded.attending, men = excluded.men,
             women = excluded.women, message = excluded.message, ip = excluded.ip, updated_at = excluded.updated_at`,
        )
        .bind(guest.id, name, attending ? 1 : 0, men, women, message, ip, now, invite)
        .run();
    } else {
      const recent = await db
        .prepare(`SELECT COUNT(*) AS n FROM invite_rsvps WHERE guest_id IS NULL AND ip = ?1 AND created_at > ?2 AND invite = ?3`)
        .bind(ip, minutesAgo(60), invite)
        .first<{ n: number }>();
      if ((recent?.n ?? 0) >= GENERAL_LIMIT) return fail("rate_limited", 429);
      await db
        .prepare(
          `INSERT INTO invite_rsvps (guest_id, name, attending, men, women, message, ip, created_at, updated_at, invite)
           VALUES (NULL, ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7, ?8)`,
        )
        .bind(name, attending ? 1 : 0, men, women, message, ip, now, invite)
        .run();
    }
    return Response.json({ ok: true }, { headers: NO_STORE });
  } catch {
    return fail("write_failed", 500);
  }
}

/**
 * An invitation's logo (?invite=<id>), stored in D1 as a data: URL. The page
 * asks for it with &v=<save time>, so each version can be cached for good.
 */
export async function logoFile(db: D1Database | null, url: URL): Promise<Response> {
  const logo = parseLogo((await readData(db, url.searchParams.get("invite") ?? "", "logo"))?.value);
  if (!logo) return notFound("No logo");
  return new Response(fromBase64(logo.base64), { headers: { "Content-Type": logo.type, "Cache-Control": FOREVER, ...INERT } });
}

/** The invitation's browser-tab icon: its mark on a disc of the theme's main colour. */
export async function tabIcon(db: D1Database | null, invite: string): Promise<Response> {
  const [config, row] = await Promise.all([loadConfig(db, invite), readData(db, invite, "logo")]);
  const [paper, main] = THEME_SWATCHES[config.theme];
  const logo = parseLogo(row?.value);
  const tinted = config.logoTint && logo ? tintLogo(logo, "#FAF6EC") : null;
  // A picture that can't be recoloured keeps its colours, on the theme's paper.
  const mark = tinted ? svgSrc(tinted) : logo ? logoSrc(logo) : svgSrc(ringsMark("#FAF6EC"));
  const disc = logo && !tinted ? paper : main;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><circle cx="120" cy="120" r="118" fill="${disc}"/>` +
    `<image href="${mark.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}" x="35" y="35" width="170" height="170"/></svg>`;
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=3600",
      ...INERT,
    },
  });
}

/**
 * The song under the invitation: /api/invite/song?invite=<id>&v=<version>. Byte ranges
 * are honoured, since browsers fetch media in pieces (Safari insists).
 */
export async function songFile(db: D1Database | null, bucket: R2Bucket | null, request: Request): Promise<Response> {
  const query = new URL(request.url).searchParams;
  const song = await loadSong(db, query.get("invite") ?? "");
  if (!song || !bucket) return notFound();
  const v = query.get("v");
  if (v && v !== song.version) return notFound();

  return mediaResponse(bucket, songKey(song.version), song.type, request);
}

/** A file from R2, whole or in the piece asked for. Each has a key of its own, so it can be cached for good. */
async function mediaResponse(bucket: R2Bucket, key: string, type: string | null, request: Request): Promise<Response> {
  const object = await bucket.get(key, { range: request.headers });
  if (!object || !("body" in object)) return notFound();

  const headers = new Headers({
    "Content-Type": type ?? object.httpMetadata?.contentType ?? "application/octet-stream",
    "Accept-Ranges": "bytes",
    "Cache-Control": FOREVER,
    "X-Content-Type-Options": "nosniff",
  });
  const range = object.range as { offset?: number; length?: number } | undefined;
  if (request.headers.has("Range") && range) {
    const offset = range.offset ?? 0;
    const length = range.length ?? object.size - offset;
    headers.set("Content-Range", `bytes ${offset}-${offset + length - 1}/${object.size}`);
    headers.set("Content-Length", String(length));
    return new Response(object.body, { status: 206, headers });
  }
  headers.set("Content-Length", String(object.size));
  return new Response(object.body, { headers });
}

/** An uploaded background: /api/invite/media/<invitation>/<file>, with ?still=1 for a video's still. */
export async function mediaFile(bucket: R2Bucket | null, ref: string, request: Request): Promise<Response> {
  if (!bucket || !isUpload(ref)) return notFound();
  return mediaResponse(bucket, mediaKey(ref, new URL(request.url).searchParams.has("still")), null, request);
}

const PHOTO_ID = /^[a-f0-9-]{36}$/;

/**
 * One photo: /api/invite/photo/<id>?s=thumb|full&slug=<link>.
 * A photo for one party's guests only is served to a link invited to that
 * party (or to whoever edits the invitation); anyone else gets a 404, as if it
 * didn't exist.
 */
export async function photoFile(
  db: D1Database | null,
  bucket: R2Bucket | null,
  id: string,
  url: URL,
  mayEdit?: (invite: string) => Promise<boolean>,
): Promise<Response> {
  if (!PHOTO_ID.test(id) || !db || !bucket) return notFound();
  const size = url.searchParams.get("s") === "full" ? "full" : "thumb";
  const slug = url.searchParams.get("slug") ?? "";

  const row = await db
    .prepare(`SELECT invite, audience, full_type, thumb_type FROM invite_photos WHERE id = ?1`)
    .bind(id)
    .first<{ invite: string; audience: string; full_type: string; thumb_type: string }>()
    .catch(() => null);
  if (!row) return notFound();

  const open = row.audience === "all";
  if (!open) {
    let allowed = mayEdit ? await mayEdit(row.invite) : false;
    if (!allowed && slug !== GENERAL_SLUG && isGuestSlug(slug)) {
      const guest = await loadGuest(db, slug);
      allowed = Boolean(guest && guest.invite === row.invite && partiesOf(guest.parties).includes(row.audience as PartyKey));
    }
    if (!allowed) return notFound();
  }

  const object = await bucket.get(photoKey(id, size));
  if (!object) return notFound();
  return new Response(object.body, {
    headers: {
      "Content-Type": size === "full" ? row.full_type : row.thumb_type,
      // Private, and short: if the admin narrows a photo's audience or deletes
      // it, no shared cache keeps serving it and browsers let go within the hour.
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/** 20261025T130000Z */
const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** RFC 5545 text: escape \ ; , and newlines, fold at 74 octets-ish. */
const icsText = (value: string) =>
  value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
function fold(line: string): string {
  const chars = Array.from(line);
  const out: string[] = [];
  let current = "";
  for (const ch of chars) {
    if (new TextEncoder().encode(current + ch).length > 73) {
      out.push(current);
      current = " " + ch;
    } else current += ch;
  }
  out.push(current);
  return out.join("\r\n");
}

/** One party as a calendar file, with a reminder the evening before: ?invite=<id>&party=men. */
export async function calendarFile(db: D1Database | null, url: URL): Promise<Response> {
  const query = url.searchParams;
  const party = query.get("party");
  const invite = query.get("invite");
  if (!isInviteId(invite) || !(await inviteExists(db, invite))) return notFound("Unknown invitation");
  const config = await loadConfig(db, invite);
  if ((party !== "men" && party !== "women") || !openParties(config).includes(party)) return notFound("Unknown party");
  const event = config.events[party as PartyKey];
  const start = startInstant(config.startsAt, config.utcOffset);
  if (!start) return notFound("No date yet");
  const end = new Date(start.getTime() + 4 * 3_600_000);

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ghawi.app//invite//AR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${invite}-${party}-${stamp(start)}@ghawi.app`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${icsText([event.title, fillTemplate("{المناسبة} {اسم العريس}", config)].filter(Boolean).join(" · "))}`,
    `LOCATION:${icsText([event.venue, event.address].filter(Boolean).join("، "))}`,
    `DESCRIPTION:${icsText([event.note, event.mapUrl, inviteUrl(invite)].filter(Boolean).join("\n"))}`,
    ...(event.mapUrl ? [`URL:${event.mapUrl}`] : []),
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "TRIGGER:-PT12H",
    `DESCRIPTION:${icsText(event.title)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].map(fold);

  return new Response(lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${invite}-${party}.ics"`,
      "Cache-Control": "no-store",
    },
  });
}

export type LinkPicture = {
  /** The picture itself, when the owner uploaded one or this one was drawn before. */
  ready: Response | null;
  /** Where the drawn one is kept: a new place whenever something it is drawn from changes. */
  key: string;
};

/**
 * The picture WhatsApp and Telegram show with a link, if it is there already;
 * drawing it is /invite/<id>/og.png's. Null when there is no such invitation.
 */
export async function linkPicture(db: D1Database | null, bucket: R2Bucket | null, invite: string): Promise<LinkPicture | null> {
  if (!(await inviteExists(db, invite))) return null;
  const [config, versions] = await Promise.all([loadConfig(db, invite), imageVersions(db, invite)]);
  // From the settings as they are, never from the address: ?v= can say anything.
  const key = `${linkPictures(invite)}${pictureVersion(config, versions)}.png`;
  const uploaded = versions.share ? parseLogo((await readData(db, invite, "share"))?.value) : null;
  if (uploaded) {
    return { key, ready: new Response(fromBase64(uploaded.base64), { headers: { "Content-Type": uploaded.type, "Cache-Control": FOREVER, "X-Content-Type-Options": "nosniff" } }) };
  }
  const kept = await bucket?.get(key).catch(() => null);
  return { key, ready: kept ? new Response(kept.body, { headers: PNG }) : null };
}

/** The page links it with ?v=<what it was drawn from>, so each version can be kept for good. */
export const PNG = { "Content-Type": "image/png", "Cache-Control": FOREVER };
