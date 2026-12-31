import { NextResponse } from "next/server";
import { deleteData, loadConfig, requireEditor, writeData } from "@/lib/invite-server";

/*
 * The invitation editor → Logo and link picture: ?invite=<id>&kind=logo|share.
 * Uploading replaces it; deleting goes back to the drawn rings, or to the
 * picture drawn from the logo. A logo's `tint` says whether its shape can take
 * the theme's colour; a photo or a filled square can't, and is shown as it is.
 */

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: noStore });
const DATA_URL = { logo: /^data:image\/(?:png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/, share: /^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/=]+$/ };
/** ~600 KB of image; D1 rows stay well under their limit. */
const MAX_CHARS = 820_000;

function kindOf(request: Request): "logo" | "share" | null {
  const kind = new URL(request.url).searchParams.get("kind");
  return kind === "logo" || kind === "share" ? kind : null;
}

export async function PUT(request: Request) {
  const auth = await requireEditor(request);
  if ("error" in auth) return fail(auth.error, auth.status);
  const kind = kindOf(request);
  if (!kind) return fail("bad_kind");

  let dataUrl: unknown;
  let tint: unknown;
  try {
    ({ dataUrl, tint } = (await request.json()) as { dataUrl?: unknown; tint?: unknown });
  } catch {
    return fail("invalid_json");
  }
  if (typeof dataUrl !== "string" || !DATA_URL[kind].test(dataUrl)) return fail("bad_image");
  if (dataUrl.length > MAX_CHARS) return fail("too_large", 413);

  try {
    if (kind === "logo" && typeof tint === "boolean") {
      const config = await loadConfig(auth.db, auth.invite);
      if (config.logoTint !== tint) await writeData(auth.db, auth.invite, "config", JSON.stringify({ ...config, logoTint: tint }));
    }
    return NextResponse.json({ ok: true, version: await writeData(auth.db, auth.invite, kind, dataUrl) }, { headers: noStore });
  } catch {
    return fail("write_failed", 500);
  }
}

export async function DELETE(request: Request) {
  const auth = await requireEditor(request);
  if ("error" in auth) return fail(auth.error, auth.status);
  const kind = kindOf(request);
  if (!kind) return fail("bad_kind");
  try {
    await deleteData(auth.db, auth.invite, kind);
    return NextResponse.json({ ok: true, version: null }, { headers: noStore });
  } catch {
    return fail("delete_failed", 500);
  }
}
