import { cookies } from "next/headers";
import { ADMIN_COOKIE, type AdminEnv, getEnv, isAuthenticated } from "@/lib/admin-server";
import { coordsFromMapUrl, type InviteConfig } from "@/lib/invite";
import { inviteExists, readData, writeData } from "@/lib/invite-data";
import { isInviteId, MAIN_INVITE } from "@/lib/invite-domains";
import { ownerOf } from "@/lib/invite-accounts";

/*
 * The invitations inside Next.js: where their database and files are (they
 * share the site's, CONTACT_DB) and who may edit what. The reading and writing
 * itself is invite-data.ts, passed on from here.
 */
export * from "@/lib/invite-data";

export async function inviteDb(): Promise<D1Database | null> {
  const env = ((await getEnv()) ?? {}) as AdminEnv;
  return env.CONTACT_DB ?? null;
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

/** True for whoever may edit this invitation: their previews see every photo and the thank-you page early. */
export async function isEditor(invite: string): Promise<boolean> {
  const env = ((await getEnv()) ?? {}) as AdminEnv;
  const jar = await cookies();
  if (await isAuthenticated(jar.get(ADMIN_COOKIE)?.value, env)) return true;
  return Boolean(env.CONTACT_DB && (await ownerOf(env.CONTACT_DB, invite)));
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
