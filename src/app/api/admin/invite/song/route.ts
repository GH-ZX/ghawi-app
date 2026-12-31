import { NextResponse } from "next/server";
import { deleteData, loadSong, photosBucket, requireEditor, songKey, writeData, type InviteSong } from "@/lib/invite-server";

/*
 * The invitation editor → Song: a video (or audio file) whose sound plays under
 * the invitation. The file goes to R2 as-is; D1 keeps which one is current.
 */

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };
const TYPES = /^(?:video\/(?:mp4|quicktime|webm)|audio\/(?:mpeg|mp4|x-m4a|aac|ogg|wav|webm))$/;
/** Read into memory whole, so kept well under the Worker's 128 MB. */
const MAX_BYTES = 60 * 1024 * 1024;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: noStore });

export async function GET(request: Request) {
  const auth = await requireEditor(request);
  if ("error" in auth) return fail(auth.error, auth.status);
  return NextResponse.json({ song: await loadSong(auth.db, auth.invite) }, { headers: noStore });
}

/** The raw file is the body; its name rides in ?name=. */
export async function PUT(request: Request) {
  const auth = await requireEditor(request);
  if ("error" in auth) return fail(auth.error, auth.status);
  const bucket = await photosBucket();
  if (!bucket) return fail("no_storage", 503);

  const type = (request.headers.get("Content-Type") ?? "").split(";")[0].trim().toLowerCase();
  if (!TYPES.test(type)) return fail("bad_type", 400);
  const declared = Number(request.headers.get("Content-Length"));
  if (Number.isFinite(declared) && declared > MAX_BYTES) return fail("too_large", 413);
  // Read whole: the body's length isn't always known to the Worker, and R2 needs it.
  let bytes: ArrayBuffer;
  try {
    bytes = await request.arrayBuffer();
  } catch {
    return fail("read_failed", 400);
  }
  const size = bytes.byteLength;
  if (size === 0) return fail("empty", 400);
  if (size > MAX_BYTES) return fail("too_large", 413);

  const previous = await loadSong(auth.db, auth.invite);
  const version = `${new Date().toISOString().replace(/[^0-9]/g, "")}${crypto.randomUUID().slice(0, 8)}`;
  const name = (new URL(request.url).searchParams.get("name") ?? "").slice(0, 120);
  try {
    await bucket.put(songKey(version), bytes, { httpMetadata: { contentType: type } });
    const song: InviteSong = { version, type, name, size };
    await writeData(auth.db, auth.invite, "song", JSON.stringify(song));
    if (previous) await bucket.delete(songKey(previous.version)).catch(() => undefined);
    return NextResponse.json({ ok: true, song }, { headers: noStore });
  } catch {
    return fail("write_failed", 500);
  }
}

export async function DELETE(request: Request) {
  const auth = await requireEditor(request);
  if ("error" in auth) return fail(auth.error, auth.status);
  const [song, bucket] = await Promise.all([loadSong(auth.db, auth.invite), photosBucket()]);
  try {
    await deleteData(auth.db, auth.invite, "song");
    if (song && bucket) await bucket.delete(songKey(song.version)).catch(() => undefined);
    return NextResponse.json({ ok: true, song: null }, { headers: noStore });
  } catch {
    return fail("delete_failed", 500);
  }
}
