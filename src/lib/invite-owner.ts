import { cookies } from "next/headers";
import { createSessionToken, hashSecret, readSessionToken, verifyPassword } from "@/lib/admin-auth";
import { type AdminEnv, getEnv } from "@/lib/admin-server";

/*
 * An invitation's owner edits it at <its address>/edit with a code, and can
 * reach nothing else: not the site's admin, not another invitation. The admin
 * makes the code in Admin → Other; only its hash is kept. A new code, or
 * turning it off, raises `owner_rev` and signs everyone out.
 */

const COOKIE = "ghawi_invite";
const TTL_SECONDS = 60 * 60 * 24 * 30;

/** 32 unambiguous characters (no 0/o, 1/l), so 256 divides evenly and every one is as likely. */
const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

/** "k7m2-qx9w-bepr": twelve characters, 60 bits. */
export function newCode(): string {
  const chars = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => ALPHABET[b % ALPHABET.length]).join("");
  return chars.replace(/(.{4})(?=.)/g, "$1-");
}

/** As typed on a phone: capitals, spaces and missing dashes are all fine. */
const normal = (code: string) => code.toLowerCase().replace(/[^a-z0-9]/g, "");

export const hashCode = (code: string) => hashSecret(normal(code));

/** Signed with a key of its own, so an owner's session can never pass for the admin's. */
const ownerKey = (secret: string) => `${secret}:invite-owner`;

type OwnerRow = { owner_hash: string | null; owner_rev: number };

const ownerRow = (db: D1Database, invite: string) =>
  db
    .prepare(`SELECT owner_hash, owner_rev FROM invites WHERE id = ?1`)
    .bind(invite)
    .first<OwnerRow>()
    .catch(() => null);

/** True when this browser is signed in as the invitation's owner, with the code still in force. */
export async function ownerOf(db: D1Database, invite: string): Promise<boolean> {
  const env = ((await getEnv()) ?? {}) as AdminEnv;
  if (!env.ADMIN_SESSION_SECRET) return false;
  const who = await readSessionToken(ownerKey(env.ADMIN_SESSION_SECRET), (await cookies()).get(COOKIE)?.value);
  if (!who?.startsWith(`${invite}:`)) return false;
  const row = await ownerRow(db, invite);
  return Boolean(row?.owner_hash) && who === `${invite}:${row!.owner_rev}`;
}

/** Checks a code and, when it is right, signs this browser in for 30 days. */
export async function signInOwner(db: D1Database, invite: string, code: string): Promise<boolean> {
  const env = ((await getEnv()) ?? {}) as AdminEnv;
  if (!env.ADMIN_SESSION_SECRET) return false;
  const row = await ownerRow(db, invite);
  if (!row?.owner_hash || !(await verifyPassword(normal(code), row.owner_hash))) return false;
  (await cookies()).set(COOKIE, await createSessionToken(ownerKey(env.ADMIN_SESSION_SECRET), `${invite}:${row.owner_rev}`, TTL_SECONDS), {
    httpOnly: true,
    secure: true,
    // Lax, not strict: the edit link is opened from WhatsApp.
    sameSite: "lax",
    path: "/",
    maxAge: TTL_SECONDS,
  });
  return true;
}

export async function signOutOwner(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
