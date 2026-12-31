import { NextResponse } from "next/server";
import { INVITE_DOMAINS, isInviteId, MAIN_INVITE } from "@/lib/invite-domains";
import { isEnded } from "@/lib/invite";
import { hashCode, newCode } from "@/lib/invite-owner";
import { inviteExists, loadConfig, photoKey, photosBucket, readData, requireAdminDb, loadSong, songKey, writeData } from "@/lib/invite-server";

/*
 * Admin → Other: the invitations themselves. List them, start one (a copy of
 * the general invitation), name it, make or withdraw its owner's code, delete
 * it. The site's admin only; an owner never reaches this.
 */

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: noStore });

type Row = { id: string; label: string; has_code: number; guests: number; replies: number };

export async function GET() {
  const auth = await requireAdminDb();
  if ("error" in auth) return fail(auth.error, auth.status);
  try {
    const rows = await auth.db
      .prepare(
        `SELECT i.id, i.label, i.owner_hash IS NOT NULL AS has_code,
                (SELECT COUNT(*) FROM invite_guests g WHERE g.invite = i.id) AS guests,
                (SELECT COUNT(*) FROM invite_rsvps r WHERE r.invite = i.id) AS replies
         FROM invites i ORDER BY i.id <> ?1, i.created_at DESC, i.id`,
      )
      .bind(MAIN_INVITE)
      .all<Row>();
    const invites = await Promise.all(
      (rows.results ?? []).map(async (row) => {
        const config = await loadConfig(auth.db, row.id);
        return {
          id: row.id,
          label: row.label,
          hasCode: row.has_code === 1,
          guests: row.guests,
          replies: row.replies,
          couple: `${config.groomShort} ♥ ${config.brideDisplay}`,
          occasion: config.occasion,
          startsAt: config.startsAt,
          ended: isEnded(config),
        };
      }),
    );
    return NextResponse.json({ invites }, { headers: noStore });
  } catch {
    return fail("query_failed", 500);
  }
}

type Body = { id?: unknown; label?: unknown; code?: unknown };

async function read(request: Request): Promise<Body> {
  try {
    return (await request.json()) as Body;
  } catch {
    return {};
  }
}

const labelOf = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, 60) : "");

/** Start an invitation: the general one's settings and logo, with no guests, photos or song. */
export async function POST(request: Request) {
  const auth = await requireAdminDb();
  if ("error" in auth) return fail(auth.error, auth.status);
  const body = await read(request);
  const id = typeof body.id === "string" ? body.id.trim().toLowerCase() : "";
  const label = labelOf(body.label);
  // "edit" would shadow nothing, but an address that reads like a page confuses people.
  if (!isInviteId(id) || ["edit", "general", "admin", "api"].includes(id)) return fail("bad_id");
  if (!label) return fail("need_label");
  if (await inviteExists(auth.db, id)) return fail("taken", 409);
  try {
    await auth.db.prepare(`INSERT INTO invites (id, label) VALUES (?1, ?2)`).bind(id, label).run();
    for (const key of ["config", "logo"] as const) {
      const row = await readData(auth.db, MAIN_INVITE, key);
      if (row) await writeData(auth.db, id, key, row.value);
    }
    return NextResponse.json({ ok: true, id }, { headers: noStore });
  } catch {
    return fail("write_failed", 500);
  }
}

/** Rename ({ id, label }), make a new code ({ id, code: "new" }) or withdraw it ({ id, code: "off" }). */
export async function PATCH(request: Request) {
  const auth = await requireAdminDb();
  if ("error" in auth) return fail(auth.error, auth.status);
  const body = await read(request);
  if (!isInviteId(body.id) || !(await inviteExists(auth.db, body.id))) return fail("bad_id", 404);
  try {
    if (body.code === "new" || body.code === "off") {
      const code = body.code === "new" ? newCode() : null;
      await auth.db
        .prepare(`UPDATE invites SET owner_hash = ?1, owner_rev = owner_rev + 1 WHERE id = ?2`)
        .bind(code ? await hashCode(code) : null, body.id)
        .run();
      // Shown this once; only its hash is kept.
      return NextResponse.json({ ok: true, code }, { headers: noStore });
    }
    const label = labelOf(body.label);
    if (!label) return fail("need_label");
    await auth.db.prepare(`UPDATE invites SET label = ?1 WHERE id = ?2`).bind(label, body.id).run();
    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch {
    return fail("write_failed", 500);
  }
}

/** Delete an invitation with everything in it. One with its own subdomain stays: its address would answer nothing. */
export async function DELETE(request: Request) {
  const auth = await requireAdminDb();
  if ("error" in auth) return fail(auth.error, auth.status);
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!(await inviteExists(auth.db, id))) return fail("bad_id", 404);
  if (id in INVITE_DOMAINS) return fail("has_domain", 409);
  try {
    const [photos, song, bucket] = await Promise.all([
      auth.db.prepare(`SELECT id FROM invite_photos WHERE invite = ?1`).bind(id).all<{ id: string }>(),
      loadSong(auth.db, id),
      photosBucket(),
    ]);
    await auth.db.batch([
      auth.db.prepare(`DELETE FROM invite_rsvps WHERE invite = ?1`).bind(id),
      auth.db.prepare(`DELETE FROM invite_guests WHERE invite = ?1`).bind(id),
      auth.db.prepare(`DELETE FROM invite_photos WHERE invite = ?1`).bind(id),
      auth.db.prepare(`DELETE FROM invite_data WHERE invite = ?1`).bind(id),
      auth.db.prepare(`DELETE FROM invites WHERE id = ?1`).bind(id),
    ]);
    const files = [...(photos.results ?? []).flatMap((p) => [photoKey(p.id, "full"), photoKey(p.id, "thumb")]), ...(song ? [songKey(song.version)] : [])];
    // R2 takes up to a thousand keys at a time; 300 photos are 600.
    if (files.length) await bucket?.delete(files).catch(() => undefined);
    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch {
    return fail("delete_failed", 500);
  }
}
