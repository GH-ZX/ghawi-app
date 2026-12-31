import { NextResponse } from "next/server";
import { type AdminEnv, getEnv } from "@/lib/admin-server";
import { cleanUsername, hashPassword, isUsername, passwordProblem } from "@/lib/invite-accounts";
import { isInviteId, MAIN_INVITE } from "@/lib/invite-domains";
import { createInvite, isFreeInviteId, requireAdminDb } from "@/lib/invite-server";

/*
 * The people who edit their own invitation: list them, add one, set a
 * password, pause or delete an account. The site's admin only.
 */

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: noStore });

type Row = { username: string; name: string; has_password: number; active: number; last_seen: string | null; invites: string | null };

export async function GET() {
  const auth = await requireAdminDb();
  if ("error" in auth) return fail(auth.error, auth.status);
  try {
    const rows = await auth.db
      .prepare(
        `SELECT a.username, a.name, a.password_hash IS NOT NULL AS has_password, a.active, a.last_seen,
                (SELECT GROUP_CONCAT(i.id) FROM invites i WHERE i.owner = a.username) AS invites
         FROM invite_accounts a ORDER BY a.created_at DESC, a.username`,
      )
      .all<Row>();
    const accounts = (rows.results ?? []).map((row) => ({
      username: row.username,
      name: row.name,
      hasPassword: row.has_password === 1,
      active: row.active === 1,
      lastSeen: row.last_seen,
      invites: row.invites ? row.invites.split(",") : [],
    }));
    return NextResponse.json({ accounts }, { headers: noStore });
  } catch {
    return fail("query_failed", 500);
  }
}

type Body = { username?: unknown; name?: unknown; password?: unknown; active?: unknown; invite?: unknown };

async function read(request: Request): Promise<Body> {
  try {
    return (await request.json()) as Body;
  } catch {
    return {};
  }
}

const nameOf = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, 60) : "");

/** Add a person: { username, name, password, invite }, where `invite` is one nobody owns yet, "new" for their own at /p/<username>, or "". */
export async function POST(request: Request) {
  const auth = await requireAdminDb();
  if ("error" in auth) return fail(auth.error, auth.status);
  const { db } = auth;
  const env = ((await getEnv()) ?? {}) as AdminEnv;
  const body = await read(request);
  const username = cleanUsername(body.username);
  const name = nameOf(body.name);
  const password = typeof body.password === "string" ? body.password.slice(0, 1024) : "";
  if (!isUsername(username) || username === env.ADMIN_USERNAME?.toLowerCase()) return fail("bad_username");
  if (!name) return fail("need_name");
  const problem = passwordProblem(password, username);
  if (problem) return fail(problem);
  try {
    if (await db.prepare(`SELECT 1 AS yes FROM invite_accounts WHERE username = ?1`).bind(username).first()) return fail("username_taken", 409);
    // Everything about the invitation is settled before the account is made.
    const own = body.invite === "new" ? username : null;
    if (own && !isFreeInviteId(own)) return fail("bad_username");
    if (own && (await db.prepare(`SELECT 1 AS yes FROM invites WHERE id = ?1`).bind(own).first())) return fail("invite_taken", 409);
    const given = !own && isInviteId(body.invite) ? body.invite : null;
    if (given === MAIN_INVITE) return fail("general_invite");
    if (given && !(await db.prepare(`SELECT 1 AS yes FROM invites WHERE id = ?1 AND owner IS NULL`).bind(given).first())) return fail("invite_taken", 409);

    await db
      .prepare(`INSERT INTO invite_accounts (username, name, password_hash) VALUES (?1, ?2, ?3)`)
      .bind(username, name, await hashPassword(password))
      .run();
    if (own) await createInvite(db, own, name, username);
    if (given) await db.prepare(`UPDATE invites SET owner = ?1 WHERE id = ?2 AND owner IS NULL`).bind(username, given).run();
    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch {
    return fail("write_failed", 500);
  }
}

/** { username, password } sets a new one, { username, active } pauses or resumes, { username, name } renames. */
export async function PATCH(request: Request) {
  const auth = await requireAdminDb();
  if ("error" in auth) return fail(auth.error, auth.status);
  const body = await read(request);
  const username = cleanUsername(body.username);
  try {
    let result: D1Result;
    if (typeof body.password === "string") {
      const password = body.password.slice(0, 1024);
      const problem = passwordProblem(password, username);
      if (problem) return fail(problem);
      // A new `rev` signs out whoever came in with the old password.
      result = await auth.db
        .prepare(`UPDATE invite_accounts SET password_hash = ?1, rev = rev + 1, active = 1 WHERE username = ?2`)
        .bind(await hashPassword(password), username)
        .run();
    } else if (typeof body.active === "boolean") {
      result = await auth.db
        .prepare(`UPDATE invite_accounts SET active = ?1, rev = rev + 1 WHERE username = ?2`)
        .bind(body.active ? 1 : 0, username)
        .run();
    } else {
      const name = nameOf(body.name);
      if (!name) return fail("need_name");
      result = await auth.db.prepare(`UPDATE invite_accounts SET name = ?1 WHERE username = ?2`).bind(name, username).run();
    }
    return result.meta.changes ? NextResponse.json({ ok: true }, { headers: noStore }) : fail("no_account", 404);
  } catch {
    return fail("write_failed", 500);
  }
}

/** Delete the account. Its invitations stay, with nobody but the admin to edit them. */
export async function DELETE(request: Request) {
  const auth = await requireAdminDb();
  if ("error" in auth) return fail(auth.error, auth.status);
  const username = cleanUsername(new URL(request.url).searchParams.get("username"));
  try {
    await auth.db.batch([
      auth.db.prepare(`UPDATE invites SET owner = NULL WHERE owner = ?1`).bind(username),
      auth.db.prepare(`DELETE FROM invite_accounts WHERE username = ?1`).bind(username),
    ]);
    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch {
    return fail("delete_failed", 500);
  }
}
