import { NextResponse } from "next/server";
import { isInviteId } from "@/lib/invite-domains";
import { signInOwner, signOutOwner } from "@/lib/invite-owner";
import { inviteDb } from "@/lib/invite-server";
import { clientIp, minutesAgo } from "@/lib/request";

/* <an invitation's address>/edit: its owner signs in with the code, or out. */

export const dynamic = "force-dynamic";

const MAX_ATTEMPTS = 8;
const LOCKOUT_MINUTES = 15;
const noStore = { "Cache-Control": "no-store" };
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: noStore });

export async function POST(request: Request) {
  let body: { invite?: unknown; code?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail("invalid_json", 400);
  }
  const db = await inviteDb();
  if (!db) return fail("unavailable", 503);

  // The admin's throttle table, counted apart from the admin's own sign-in.
  const key = `invite:${clientIp(request)}`;
  const cutoff = minutesAgo(LOCKOUT_MINUTES);
  try {
    // Counted before the check, so parallel guesses can't slip past it.
    const row = await db
      .prepare(
        `INSERT INTO admin_login_attempts (ip, attempts, last_attempt)
         VALUES (?1, 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
         ON CONFLICT(ip) DO UPDATE SET
           attempts = CASE WHEN last_attempt < ?2 THEN 1 ELSE attempts + 1 END,
           last_attempt = strftime('%Y-%m-%dT%H:%M:%fZ','now')
         RETURNING attempts`,
      )
      .bind(key, cutoff)
      .first<{ attempts: number }>();
    if ((row?.attempts ?? 0) > MAX_ATTEMPTS) return fail("locked", 429);
  } catch {
    // Fail closed: a throttle that can't be counted must not allow endless guesses.
    return fail("unavailable", 503);
  }

  const code = typeof body.code === "string" ? body.code.slice(0, 64) : "";
  if (!isInviteId(body.invite) || !(await signInOwner(db, body.invite, code))) return fail("wrong_code", 401);
  await db.prepare(`DELETE FROM admin_login_attempts WHERE ip = ?1`).bind(key).run().catch(() => undefined);
  return NextResponse.json({ ok: true }, { headers: noStore });
}

export async function DELETE() {
  await signOutOwner();
  return NextResponse.json({ ok: true }, { headers: noStore });
}
