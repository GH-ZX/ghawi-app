import {
  DEFAULT_CONFIG,
  isInviteTheme,
  isParties,
  isPhotoAudience,
  type InviteConfig,
  type InviteGuest,
  type InvitePhoto,
  type InviteRsvp,
  type PhotoAudience,
  sanitizeConfig,
} from "@/lib/invite";
import { isInviteId } from "@/lib/invite-domains";

/*
 * What the invitations read and write, given a database: `invites` has a row
 * per invitation, `invite_data` its documents (the config, the logo, the link
 * picture, the song) under (invite, key), and guests, replies and photos carry
 * the invitation they belong to.
 *
 * No Next.js here: worker.ts answers guests with these before Next.js is
 * loaded (invite-edge.ts). Who is asking is invite-server.ts.
 */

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

/** Where an invitation's drawn link picture is kept (app/invite/[invite]/og.png). */
export const linkPictures = (invite: string) => `og/${invite}/`;

/** And its drawn pages (invite-edge.ts). */
export const drawnPages = (invite: string) => `pages/${invite}/`;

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

/** Backgrounds an invitation's owner uploaded (invite-looks.ts): "<invitation>/<file>", and a video's still beside it. */
export const mediaFiles = (invite: string) => `media/${invite}/`;
export const mediaKey = (ref: string, still = false) => `media/${ref}${still ? ".still" : ""}`;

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
