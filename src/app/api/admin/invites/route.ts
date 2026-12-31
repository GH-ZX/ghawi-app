import { NextResponse } from "next/server";
import { INVITE_DOMAINS, isInviteId, MAIN_INVITE } from "@/lib/invite-domains";
import { isEnded } from "@/lib/invite";
import { createInvite, drawnPages, inviteExists, isFreeInviteId, linkPictures, loadConfig, loadSong, mediaFiles, photoKey, photosBucket, requireAdminDb, songKey } from "@/lib/invite-server";

/*
 * Admin → Other: the invitations themselves. List them, start one (a copy of
 * the general invitation), name it, say whose it is, delete it. The site's
 * admin only; an owner never reaches this.
 */

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: noStore });

type Row = { id: string; label: string; owner: string | null; guests: number; replies: number };

export async function GET() {
  const auth = await requireAdminDb();
  if ("error" in auth) return fail(auth.error, auth.status);
  try {
    const rows = await auth.db
      .prepare(
        `SELECT i.id, i.label, i.owner,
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
          owner: row.owner,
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

type Body = { id?: unknown; label?: unknown; owner?: unknown };

async function read(request: Request): Promise<Body> {
  try {
    return (await request.json()) as Body;
  } catch {
    return {};
  }
}

const labelOf = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, 60) : "");

/** Start an invitation nobody owns yet. */
export async function POST(request: Request) {
  const auth = await requireAdminDb();
  if ("error" in auth) return fail(auth.error, auth.status);
  const body = await read(request);
  const id = typeof body.id === "string" ? body.id.trim().toLowerCase() : "";
  const label = labelOf(body.label);
  if (!isFreeInviteId(id)) return fail("bad_id");
  if (!label) return fail("need_label");
  if (await inviteExists(auth.db, id)) return fail("taken", 409);
  try {
    await createInvite(auth.db, id, label);
    return NextResponse.json({ ok: true, id }, { headers: noStore });
  } catch {
    return fail("write_failed", 500);
  }
}

/** Rename ({ id, label }), or hand it to an account ({ id, owner }), null for nobody. */
export async function PATCH(request: Request) {
  const auth = await requireAdminDb();
  if ("error" in auth) return fail(auth.error, auth.status);
  const body = await read(request);
  if (!isInviteId(body.id) || !(await inviteExists(auth.db, body.id))) return fail("bad_id", 404);
  try {
    if (body.owner !== undefined) {
      // The general invitation is the admin's: every new one is a copy of it.
      if (body.id === MAIN_INVITE) return fail("general_invite");
      const owner = body.owner === null ? null : String(body.owner);
      if (owner && !(await auth.db.prepare(`SELECT 1 AS yes FROM invite_accounts WHERE username = ?1`).bind(owner).first())) return fail("no_account", 404);
      await auth.db.prepare(`UPDATE invites SET owner = ?1 WHERE id = ?2`).bind(owner, body.id).run();
      return NextResponse.json({ ok: true }, { headers: noStore });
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
    const kept = await Promise.all([linkPictures(id), drawnPages(id), mediaFiles(id)].map((prefix) => bucket?.list({ prefix }).catch(() => null)));
    const drawn = kept.flatMap((list) => list?.objects.map((o) => o.key) ?? []);
    const files = [...drawn, ...(photos.results ?? []).flatMap((p) => [photoKey(p.id, "full"), photoKey(p.id, "thumb")]), ...(song ? [songKey(song.version)] : [])];
    // R2 takes up to a thousand keys at a time; 300 photos are 600.
    if (files.length) await bucket?.delete(files).catch(() => undefined);
    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch {
    return fail("delete_failed", 500);
  }
}
