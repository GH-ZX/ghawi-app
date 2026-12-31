import { cookies } from "next/headers";
import { createSessionToken, hashSecret, readSessionToken, verifyPassword } from "@/lib/admin-auth";
import { type AdminEnv, getEnv } from "@/lib/admin-server";
import { isInviteId } from "@/lib/invite-domains";

/*
 * The people who run their own invitation. Each has a user name and a
 * password, signs in at invite.ghawi.app/dashboard and reaches the
 * invitations they own (`invites.owner`) and nothing else: not another
 * invitation, not the site's admin. The site's admin makes the accounts and
 * sets every password; only its hash is kept. A new password, or a pause,
 * raises `rev`, which signs the person out everywhere.
 */

const COOKIE = "ghawi_invite";
const TTL_SECONDS = 60 * 60 * 24 * 30;

/** Shaped like an invitation's id, so a person's own invitation can sit at /p/<their user name>. */
export const isUsername = (value: unknown): value is string => isInviteId(value) && value.length >= 3;

/** As typed on a phone, which likes to start with a capital and end with a space. */
export const cleanUsername = (value: unknown): string => (typeof value === "string" ? value.trim().toLowerCase().slice(0, 64) : "");

export const PASSWORD_MIN = 8;
const COMMON = /^(?:(.)\1+|\d+|password\d*|qwerty\w*|abcd?1234|iloveyou)$/i;

/** Why a password won't do, or null when it will. */
export function passwordProblem(password: string, username: string): "short_password" | "weak_password" | null {
  if (password.length < PASSWORD_MIN) return "short_password";
  if (password.toLowerCase().includes(username) || COMMON.test(password)) return "weak_password";
  return null;
}

/** Signed with a key of its own, so a person's session can never pass for the admin's. */
const accountKey = (secret: string) => `${secret}:invite-account`;

export type Account = { username: string; name: string };
type AccountRow = Account & { password_hash: string | null; rev: number; active: number };

const accountRow = (db: D1Database, username: string) =>
  db
    .prepare(`SELECT username, name, password_hash, rev, active FROM invite_accounts WHERE username = ?1`)
    .bind(username)
    .first<AccountRow>()
    .catch(() => null);

/** Whoever this browser is signed in as, while their account and password still stand. */
export async function currentAccount(db: D1Database): Promise<Account | null> {
  const env = ((await getEnv()) ?? {}) as AdminEnv;
  if (!env.ADMIN_SESSION_SECRET) return null;
  const who = await readSessionToken(accountKey(env.ADMIN_SESSION_SECRET), (await cookies()).get(COOKIE)?.value);
  const [username, rev] = who?.split(":") ?? [];
  if (!isUsername(username)) return null;
  const row = await accountRow(db, username);
  return row?.active && row.password_hash && String(row.rev) === rev ? { username: row.username, name: row.name } : null;
}

/** True when this browser is signed in as the invitation's owner. */
export async function ownerOf(db: D1Database, invite: string): Promise<boolean> {
  const account = await currentAccount(db);
  if (!account) return false;
  return Boolean(
    await db
      .prepare(`SELECT 1 AS yes FROM invites WHERE id = ?1 AND owner = ?2`)
      .bind(invite, account.username)
      .first()
      .catch(() => null),
  );
}

/** What a wrong user name is checked against, so it takes as long as a wrong password. */
const NOBODY = `pbkdf2$100000$${btoa("0123456789abcdef")}$${btoa("0123456789abcdef0123456789abcdef")}`;

/** Checks a user name and password and, when they are right, signs this browser in for 30 days. */
export async function signInAccount(db: D1Database, username: string, password: string): Promise<boolean> {
  const env = ((await getEnv()) ?? {}) as AdminEnv;
  if (!env.ADMIN_SESSION_SECRET) return false;
  const row = isUsername(username) ? await accountRow(db, username) : null;
  const right = await verifyPassword(password, row?.password_hash ?? NOBODY);
  if (!right || !row?.password_hash || !row.active) return false;
  (await cookies()).set(COOKIE, await createSessionToken(accountKey(env.ADMIN_SESSION_SECRET), `${row.username}:${row.rev}`, TTL_SECONDS), {
    httpOnly: true,
    secure: true,
    // Lax, not strict: the dashboard is opened from a link in WhatsApp.
    sameSite: "lax",
    path: "/",
    maxAge: TTL_SECONDS,
  });
  await db
    .prepare(`UPDATE invite_accounts SET last_seen = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE username = ?1`)
    .bind(row.username)
    .run()
    .catch(() => undefined);
  return true;
}

export async function signOutAccount(): Promise<void> {
  (await cookies()).delete(COOKIE);
}

export const hashPassword = (password: string) => hashSecret(password);
