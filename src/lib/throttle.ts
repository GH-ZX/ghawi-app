import { minutesAgo } from "@/lib/request";

export const LOCKOUT_MINUTES = 15;

/**
 * Counts a sign-in try under `key` in the admin's throttle table and says
 * whether it is still within `max`. Counted before the check, so parallel
 * guesses can't slip past it. Throws when it can't count: the caller must
 * then refuse, not allow endless guesses.
 */
export async function withinTries(db: D1Database, key: string, max: number): Promise<boolean> {
  const row = await db
    .prepare(
      `INSERT INTO admin_login_attempts (ip, attempts, last_attempt)
       VALUES (?1, 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
       ON CONFLICT(ip) DO UPDATE SET
         attempts = CASE WHEN last_attempt < ?2 THEN 1 ELSE attempts + 1 END,
         last_attempt = strftime('%Y-%m-%dT%H:%M:%fZ','now')
       RETURNING attempts`,
    )
    .bind(key, minutesAgo(LOCKOUT_MINUTES))
    .first<{ attempts: number }>();
  return (row?.attempts ?? 0) <= max;
}

export async function forgetTries(db: D1Database, ...keys: string[]): Promise<void> {
  await db.batch(keys.map((key) => db.prepare(`DELETE FROM admin_login_attempts WHERE ip = ?1`).bind(key))).catch(() => undefined);
}
