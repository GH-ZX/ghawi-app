import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ADMIN_COOKIE, type AdminEnv, createSessionToken, getEnv, sessionCookieOptions, verifyPassword } from "@/lib/admin-server";
import { cleanUsername, signInAccount, signOutAccount } from "@/lib/invite-accounts";
import { clientIp } from "@/lib/request";
import { forgetTries, withinTries } from "@/lib/throttle";

/*
 * invite.ghawi.app/dashboard: one form for everybody. The site's admin signs
 * in with the same user name and password as on ghawi.app/admin and gets the
 * same session; anyone else is an account of theirs (lib/invite-accounts.ts).
 */

export const dynamic = "force-dynamic";

const MAX_TRIES = 8;
/** For one user name from anywhere: a guesser with many addresses, or an account of their own to reset the first count. */
const MAX_TRIES_PER_NAME = 30;
const noStore = { "Cache-Control": "no-store" };
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: noStore });

export async function POST(request: Request) {
  let body: { username?: unknown; password?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail("invalid_json", 400);
  }
  const env = ((await getEnv()) ?? {}) as AdminEnv;
  const db = env.CONTACT_DB;
  if (!db || !env.ADMIN_SESSION_SECRET) return fail("unavailable", 503);

  const username = cleanUsername(body.username);
  const password = typeof body.password === "string" ? body.password.slice(0, 1024) : "";
  const isAdmin = Boolean(env.ADMIN_USERNAME) && username === env.ADMIN_USERNAME?.toLowerCase();

  // The admin's tries here and on ghawi.app/admin are one count.
  const byIp = isAdmin ? clientIp(request) : `invite:${clientIp(request)}`;
  const byName = `invite-user:${username}`;
  try {
    const [ip, name] = await Promise.all([withinTries(db, byIp, MAX_TRIES), withinTries(db, byName, MAX_TRIES_PER_NAME)]);
    if (!ip || !name) return fail("locked", 429);
  } catch {
    return fail("unavailable", 503);
  }

  if (isAdmin) {
    if (!(await verifyPassword(password, env.ADMIN_PASSWORD_HASH))) return fail("wrong", 401);
    await signOutAccount();
    (await cookies()).set(ADMIN_COOKIE, await createSessionToken(env.ADMIN_SESSION_SECRET, env.ADMIN_USERNAME!), sessionCookieOptions);
  } else {
    if (!(await signInAccount(db, username, password))) return fail("wrong", 401);
    // One person at a time in a browser: the admin's session doesn't stay behind.
    (await cookies()).delete(ADMIN_COOKIE);
  }
  await forgetTries(db, byIp, byName);
  return NextResponse.json({ ok: true }, { headers: noStore });
}

export async function DELETE() {
  await signOutAccount();
  (await cookies()).delete(ADMIN_COOKIE);
  return NextResponse.json({ ok: true }, { headers: noStore });
}
