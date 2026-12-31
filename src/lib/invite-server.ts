import { cookies } from "next/headers";
import { ADMIN_COOKIE, type AdminEnv, getEnv, isAuthenticated } from "@/lib/admin-server";
import {
  coordsFromMapUrl,
  DEFAULT_CONFIG,
  isInviteTheme,
  isParties,
  isPhotoAudience,
  type InvitePhoto,
  type PhotoAudience,
  sanitizeConfig,
  type InviteConfig,
  type InviteGuest,
  type InviteRsvp,
} from "@/lib/invite";
import { isInviteId, MAIN_INVITE } from "@/lib/invite-domains";
import { ownerOf } from "@/lib/invite-accounts";

/*
 * D1 access for the invitations. They share the site's database (CONTACT_DB):
 * `invites` has a row per invitation, `invite_data` its documents (the
 * config, the logo, the link picture, the song) under (invite, key), and
 * guests, replies and photos carry the invitation they belong to.
 */

export async function inviteDb(): Promise<D1Database | null> {
  const env = ((await getEnv()) ?? {}) as AdminEnv;
  return env.CONTACT_DB ?? null;
}

export type DataKey = "config" | "logo" | "share" | "song";

export async function readData(db: D1Database | null, invite: string, key: DataKey): Promise<{ value: string; updated_at: string } | null> {
  if (!db) return null;
  try {
    return await db
      .prepare(`SELECT value, updated_at FROM invite_data WHERE invite = ?1 AND key = ?2`)
      .bind(invite, key)
      .first<{ value: string; updated_at: string }>();
  } catch {
    return null;
  }
}

/** Saves one document and answers its version (the save time). */
export async function writeData(db: D1Database, invite: string, key: DataKey, value: string): Promise<string> {
  const version = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO invite_data (invite, key, value, updated_at) VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT(invite, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .bind(invite, key, value, version)
    .run();
  return version;
}

export async function deleteData(db: D1Database, invite: string, key: DataKey): Promise<void> {
  await db.prepare(`DELETE FROM invite_data WHERE invite = ?1 AND key = ?2`).bind(invite, key).run();
}

/** Whether there is an invitation by this id. */
export async function inviteExists(db: D1Database | null, invite: string): Promise<boolean> {
  if (!db || !isInviteId(invite)) return false;
  try {
    return Boolean(await db.prepare(`SELECT id FROM invites WHERE id = ?1`).bind(invite).first());
  } catch {
    return false;
  }
}

/** An address that reads like a page would confuse people. */
export const isFreeInviteId = (id: unknown): id is string =>
  isInviteId(id) && !["edit", "general", "admin", "api", "dashboard", "login"].includes(id);

/** Starts an invitation: the general one's settings and logo, with no guests, photos or song. */
export async function createInvite(db: D1Database, id: string, label: string, owner: string | null = null): Promise<void> {
  await db.prepare(`INSERT INTO invites (id, label, owner) VALUES (?1, ?2, ?3)`).bind(id, label, owner).run();
  for (const key of ["config", "logo"] as const) {
    const row = await readData(db, MAIN_INVITE, key);
    if (row) await writeData(db, id, key, row.value);
  }
}

export async function loadConfig(db: D1Database | null, invite: string): Promise<InviteConfig> {
  const row = await readData(db, invite, "config");
  try {
    return row ? sanitizeConfig(JSON.parse(row.value)) : DEFAULT_CONFIG;
  } catch {
    return DEFAULT_CONFIG;
  }
}

/** When the logo and the link picture were last saved; null for one that isn't there. */
export async function imageVersions(db: D1Database | null, invite: string): Promise<{ logo: string | null; share: string | null }> {
  if (!db) return { logo: null, share: null };
  try {
    const rows = await db
      .prepare(`SELECT key, updated_at FROM invite_data WHERE invite = ?1 AND key IN ('logo', 'share')`)
      .bind(invite)
      .all<{ key: string; updated_at: string }>();
    const at = (key: string) => rows.results?.find((row) => row.key === key)?.updated_at ?? null;
    return { logo: at("logo"), share: at("share") };
  } catch {
    return { logo: null, share: null };
  }
}

export type GuestRow = {
  id: number;
  invite: string;
  slug: string;
  name: string;
  honorific: string;
  parties: string;
  seats: number;
  theme: string | null;
  note: string;
};

export function toGuest(row: GuestRow): InviteGuest {
  return {
    id: row.id,
    invite: row.invite,
    slug: row.slug,
    name: row.name,
    honorific: row.honorific,
    parties: isParties(row.parties) ? row.parties : "both",
    seats: row.seats,
    theme: isInviteTheme(row.theme) ? row.theme : null,
    note: row.note,
  };
}

/** A guest by their link. Links are unique across all invitations, so one opened at the wrong address still finds its own. */
export async function loadGuest(db: D1Database | null, slug: string): Promise<InviteGuest | null> {
  if (!db) return null;
  try {
    const row = await db
      .prepare(`SELECT id, invite, slug, name, honorific, parties, seats, theme, note FROM invite_guests WHERE slug = ?1`)
      .bind(slug)
      .first<GuestRow>();
    return row ? toGuest(row) : null;
  } catch {
    return null;
  }
}

export async function loadRsvp(db: D1Database | null, guestId: number): Promise<InviteRsvp | null> {
  if (!db) return null;
  try {
    const row = await db
      .prepare(`SELECT name, attending, men, women, message FROM invite_rsvps WHERE guest_id = ?1`)
      .bind(guestId)
      .first<{ name: string; attending: number; men: number; women: number; message: string }>();
    return row ? { ...row, attending: row.attending === 1 } : null;
  } catch {
    return null;
  }
}

/** For the site's own admin routes: a signed-in session and a database, or an error response shape. */
export async function requireAdminDb(): Promise<{ db: D1Database } | { error: string; status: number }> {
  const env = ((await getEnv()) ?? {}) as AdminEnv;
  if (!env.ADMIN_SESSION_SECRET) return { error: "not_configured", status: 503 };
  const jar = await cookies();
  if (!(await isAuthenticated(jar.get(ADMIN_COOKIE)?.value, env))) return { error: "unauthorized", status: 401 };
  if (!env.CONTACT_DB) return { error: "no_database", status: 503 };
  return { db: env.CONTACT_DB };
}

/**
 * For the routes that edit one invitation (?invite=<id>): the site's admin
 * may edit any, a person signed in to their own account only theirs.
 */
export async function requireEditor(
  request: Request,
): Promise<{ db: D1Database; invite: string; admin: boolean } | { error: string; status: number }> {
  const invite = new URL(request.url).searchParams.get("invite") ?? "";
  if (!isInviteId(invite)) return { error: "unknown_invite", status: 404 };
  const auth = await requireAdminDb();
  if (!("error" in auth)) {
    return (await inviteExists(auth.db, invite)) ? { db: auth.db, invite, admin: true } : { error: "unknown_invite", status: 404 };
  }
  if (auth.status !== 401) return auth;
  const db = await inviteDb();
  if (!db || !(await ownerOf(db, invite))) return auth;
  return { db, invite, admin: false };
}

/* ------------------------------------------------------------------ *
 *  Photos — rows in D1, files in R2 (INVITE_PHOTOS)
 * ------------------------------------------------------------------ */

export async function photosBucket(): Promise<R2Bucket | null> {
  const env = ((await getEnv()) ?? {}) as { INVITE_PHOTOS?: R2Bucket };
  return env.INVITE_PHOTOS ?? null;
}

/** Where an invitation's drawn link picture is kept (app/invite/[invite]/og.png). */
export const linkPictures = (invite: string) => `og/${invite}/`;

export const photoKey = (id: string, size: "full" | "thumb") => `photos/${id}/${size}`;

type PhotoRow = { id: string; width: number; height: number; caption: string; audience: string };

/** The photos a link may see on one page ("invite" or "ended"), in the admin's order. */
export async function loadPhotos(db: D1Database | null, invite: string, audiences: PhotoAudience[], page: "invite" | "ended"): Promise<InvitePhoto[]> {
  if (!db || audiences.length === 0) return [];
  try {
    const marks = audiences.map((_, i) => `?${i + 3}`).join(", ");
    const rows = await db
      .prepare(
        `SELECT id, width, height, caption, audience FROM invite_photos
         WHERE invite = ?2 AND placement IN (?1, 'both') AND audience IN (${marks})
         ORDER BY sort, created_at`,
      )
      .bind(page, invite, ...audiences)
      .all<PhotoRow>();
    return (rows.results ?? []).map((row) => ({ ...row, audience: isPhotoAudience(row.audience) ? row.audience : "all" }));
  } catch {
    return [];
  }
}

/** True for whoever may edit this invitation: their previews see every photo and the thank-you page early. */
export async function isEditor(invite: string): Promise<boolean> {
  const env = ((await getEnv()) ?? {}) as AdminEnv;
  const jar = await cookies();
  if (await isAuthenticated(jar.get(ADMIN_COOKIE)?.value, env)) return true;
  return Boolean(env.CONTACT_DB && (await ownerOf(env.CONTACT_DB, invite)));
}

export type InviteSong = { version: string; type: string; name: string; size: number };

export const songKey = (version: string) => `song/${version}`;

/** The uploaded song (a video whose sound plays under the invitation), or null. */
export async function loadSong(db: D1Database | null, invite: string): Promise<InviteSong | null> {
  const row = await readData(db, invite, "song");
  try {
    return row ? (JSON.parse(row.value) as InviteSong) : null;
  } catch {
    return null;
  }
}

/**
 * Coordinates for a map link: read straight from it, or from where a short
 * link (maps.app.goo.gl) redirects to.
 */
const MAPS_HOSTS = new Set(["maps.app.goo.gl", "goo.gl", "maps.google.com", "www.google.com", "google.com"]);

/** Only Google Maps hosts over https are ever fetched, at every hop. */
function isMapsHost(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && MAPS_HOSTS.has(u.hostname);
  } catch {
    return false;
  }
}

export async function resolveMapCoords(url: string): Promise<string> {
  if (!url) return "";
  const direct = coordsFromMapUrl(url);
  if (direct) return direct;
  let next = url;
  for (let hop = 0; hop < 4; hop++) {
    if (!isMapsHost(next)) return "";
    try {
      const response = await fetch(next, { redirect: "manual", signal: AbortSignal.timeout(4000) });
      const location = response.headers.get("Location");
      if (!location) return "";
      next = new URL(location, next).toString();
      const found = coordsFromMapUrl(next);
      if (found) return found;
    } catch {
      return "";
    }
  }
  return "";
}

/** Fills mapCoords for any event whose link has none yet. */
export async function withMapCoords(config: InviteConfig): Promise<InviteConfig> {
  const keys = Object.keys(config.events) as (keyof InviteConfig["events"])[];
  const events = { ...config.events };
  await Promise.all(
    keys.map(async (key) => {
      const event = events[key];
      if (event.mapUrl && !event.mapCoords) events[key] = { ...event, mapCoords: await resolveMapCoords(event.mapUrl) };
      if (!event.mapUrl && event.mapCoords) events[key] = { ...event, mapCoords: "" };
    }),
  )
  return { ...config, events };
}
