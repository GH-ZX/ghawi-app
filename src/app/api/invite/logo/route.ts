import { parseLogo } from "@/lib/invite-mark";
import { inviteDb, readData } from "@/lib/invite-server";

export const dynamic = "force-dynamic";

/**
 * An invitation's logo (?invite=<id>), stored in D1 as a data: URL. The page
 * asks for it with &v=<save time>, so each version can be cached for good.
 */
export async function GET(request: Request) {
  const invite = new URL(request.url).searchParams.get("invite") ?? "";
  const logo = parseLogo((await readData(await inviteDb(), invite, "logo"))?.value);
  if (!logo) return new Response("No logo", { status: 404, headers: { "Cache-Control": "no-store" } });

  const bytes = Uint8Array.from(atob(logo.base64), (c) => c.charCodeAt(0));
  return new Response(bytes, {
    headers: {
      "Content-Type": logo.type,
      "Cache-Control": "public, max-age=31536000, immutable",
      // An SVG opened on its own must not run anything.
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
