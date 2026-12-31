import { NextResponse } from "next/server";
import { sanitizeConfig } from "@/lib/invite";
import { imageVersions, loadConfig, requireEditor, withMapCoords, writeData } from "@/lib/invite-server";

/* The invitation editor → Settings: a whole invitation (?invite=<id>) as one JSON document in D1. */

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const auth = await requireEditor(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status, headers: noStore });
  const [config, images] = await Promise.all([loadConfig(auth.db, auth.invite), imageVersions(auth.db, auth.invite)]);
  return NextResponse.json({ config, ...images }, { headers: noStore });
}

export async function PUT(request: Request) {
  const auth = await requireEditor(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status, headers: noStore });

  let input: unknown;
  try {
    input = ((await request.json()) as { config?: unknown }).config;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400, headers: noStore });
  }

  // Whatever arrives is reshaped into a valid config; the page never sees junk.
  // A changed map link drops its old coordinates and is looked up again.
  const before = await loadConfig(auth.db, auth.invite);
  const draft = sanitizeConfig(input);
  for (const key of Object.keys(draft.events) as (keyof typeof draft.events)[]) {
    if (draft.events[key].mapUrl !== before.events[key].mapUrl) draft.events[key].mapCoords = "";
  }
  const config = await withMapCoords(draft);
  try {
    await writeData(auth.db, auth.invite, "config", JSON.stringify(config));
    return NextResponse.json({ ok: true, config }, { headers: noStore });
  } catch {
    return NextResponse.json({ error: "write_failed" }, { status: 500, headers: noStore });
  }
}
