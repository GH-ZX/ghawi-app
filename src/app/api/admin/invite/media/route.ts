import { NextResponse } from "next/server";
import { isFilm, isUpload } from "@/lib/invite-looks";
import { mediaFiles, mediaKey, photosBucket, requireEditor } from "@/lib/invite-server";

/*
 * The invitation editor → Backgrounds: pictures and videos to lie behind the
 * page or a section. Files in R2 only; the settings name the ones in use. The
 * browser makes pictures smaller and takes a video's still before sending them.
 */

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: noStore });

const TYPES: Record<string, "v" | "i"> = {
  "video/mp4": "v",
  "video/quicktime": "v",
  "video/webm": "v",
  "image/webp": "i",
  "image/jpeg": "i",
};
/** Read into memory whole, so kept well under the Worker's 128 MB; and guests download it. */
const MAX_BYTES = { v: 40 * 1024 * 1024, i: 4 * 1024 * 1024 };
/** On one invitation. */
const MAX_FILES = 30;

async function guard(request: Request) {
  const auth = await requireEditor(request);
  if ("error" in auth) return auth;
  const bucket = await photosBucket();
  return bucket ? { ...auth, bucket } : { error: "no_storage", status: 503 };
}

/** Every file, newest first, without the videos' stills. */
async function listed(bucket: R2Bucket, invite: string) {
  const { objects } = await bucket.list({ prefix: mediaFiles(invite) });
  return objects
    .map((o) => ({ ref: o.key.slice("media/".length), size: o.size, at: o.uploaded.getTime() }))
    .filter((file) => isUpload(file.ref))
    .sort((a, b) => b.at - a.at)
    .map(({ ref, size }) => ({ ref, size }));
}

export async function GET(request: Request) {
  const auth = await guard(request);
  if ("error" in auth) return fail(auth.error, auth.status);
  return NextResponse.json({ files: await listed(auth.bucket, auth.invite) }, { headers: noStore });
}

/** The raw file is the body. With ?still=<ref>, it is the picture that stands in for that video. */
export async function PUT(request: Request) {
  const auth = await guard(request);
  if ("error" in auth) return fail(auth.error, auth.status);
  const type = (request.headers.get("Content-Type") ?? "").split(";")[0].trim().toLowerCase();
  const kind = TYPES[type];
  const still = new URL(request.url).searchParams.get("still");
  if (!kind || (still !== null && kind !== "i")) return fail("bad_type");
  if (still !== null && !(isUpload(still) && isFilm(still) && still.startsWith(`${auth.invite}/`))) return fail("bad_ref");
  if (Number(request.headers.get("Content-Length")) > MAX_BYTES[kind]) return fail("too_large", 413);

  let bytes: ArrayBuffer;
  try {
    bytes = await request.arrayBuffer();
  } catch {
    return fail("read_failed");
  }
  if (!bytes.byteLength) return fail("empty");
  if (bytes.byteLength > MAX_BYTES[kind]) return fail("too_large", 413);

  try {
    if (still === null && (await listed(auth.bucket, auth.invite)).length >= MAX_FILES) return fail("too_many", 409);
    const ref = still ?? `${auth.invite}/${kind}-${crypto.randomUUID()}`;
    await auth.bucket.put(mediaKey(ref, still !== null), bytes, { httpMetadata: { contentType: type } });
    return NextResponse.json({ ok: true, file: { ref, size: bytes.byteLength } }, { headers: noStore });
  } catch {
    return fail("write_failed", 500);
  }
}

/** Refused while any invitation shows it: one that began as a copy of this one may. */
export async function DELETE(request: Request) {
  const auth = await guard(request);
  if ("error" in auth) return fail(auth.error, auth.status);
  const ref = new URL(request.url).searchParams.get("ref") ?? "";
  if (!isUpload(ref) || !ref.startsWith(`${auth.invite}/`)) return fail("bad_ref", 404);
  try {
    const used = await auth.db.prepare(`SELECT 1 AS yes FROM invite_data WHERE key = 'config' AND instr(value, ?1) > 0 LIMIT 1`).bind(ref).first();
    if (used) return fail("in_use", 409);
    await auth.bucket.delete([mediaKey(ref), mediaKey(ref, true)]);
    return NextResponse.json({ ok: true }, { headers: noStore });
  } catch {
    return fail("delete_failed", 500);
  }
}
