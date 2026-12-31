import { ImageResponse } from "next/og";
import { imageVersions, inviteDb, inviteExists, linkPictures, loadConfig, photosBucket, readData } from "@/lib/invite-server";
import { metalColor, THEME_SWATCHES } from "@/lib/invite";
import { logoSrc, markFrame, mix, parseLogo, pictureVersion, ringsMark, svgSrc, tintLogo } from "@/lib/invite-mark";

export const dynamic = "force-dynamic";

const MOTES = [
  [90, 120, 6], [210, 470, 4], [330, 90, 5], [980, 140, 6], [1100, 420, 4],
  [880, 540, 5], [160, 300, 3], [1040, 260, 3], [420, 560, 4], [760, 70, 4],
] as const;

const IVORY = "#FAF6EC";

/** The page links it with ?v=<what it was drawn from>, so each version can be kept for good. */
const CACHE = "public, max-age=31536000, immutable";
const PNG = { "Content-Type": "image/png", "Cache-Control": CACHE };

/**
 * The link preview WhatsApp and Telegram show: the owner's own picture when
 * they uploaded one, or the invitation's logo in ivory on its theme's colour,
 * framed like the envelope. No words — the image renderer can't join Arabic
 * letters; the names are in the title under it.
 *
 * Drawing one takes half a second of the Worker's time, far beyond what a
 * request is allowed on Cloudflare's free plan, so each is drawn once and kept
 * in R2 until something it was drawn from changes.
 */
export async function GET(_: Request, { params }: { params: Promise<{ invite: string }> }) {
  const { invite } = await params;
  const db = await inviteDb();
  if (!(await inviteExists(db, invite))) return new Response("No such invitation", { status: 404, headers: { "Cache-Control": "no-store" } });
  const [config, versions, bucket] = await Promise.all([loadConfig(db, invite), imageVersions(db, invite), photosBucket()]);

  const picture = versions.share ? parseLogo((await readData(db, invite, "share"))?.value) : null;
  if (picture) {
    const bytes = Uint8Array.from(atob(picture.base64), (c) => c.charCodeAt(0));
    return new Response(bytes, { headers: { "Content-Type": picture.type, "Cache-Control": CACHE, "X-Content-Type-Options": "nosniff" } });
  }

  // From the settings as they are, never from the address: ?v= can say anything.
  const key = `${linkPictures(invite)}${pictureVersion(config, versions)}.png`;
  const kept = await bucket?.get(key).catch(() => null);
  if (kept) return new Response(kept.body, { headers: PNG });

  const row = versions.logo ? await readData(db, invite, "logo") : null;
  const [paper, main] = THEME_SWATCHES[config.theme];
  const logo = parseLogo(row?.value);
  const tinted = config.logoTint && logo ? tintLogo(logo, IVORY) : null;
  // A picture that can't be recoloured keeps its colours, on the theme's paper.
  const light = Boolean(logo && !tinted);
  const mark = tinted ? svgSrc(tinted) : logo ? logoSrc(logo) : svgSrc(ringsMark(IVORY, 480));
  const line = light ? metalColor(config.metal, config.theme) : IVORY;
  const background = light
    ? `radial-gradient(circle at 50% 45%, ${mix(paper, "#ffffff", 0.6)} 0%, ${paper} 60%, ${mix(paper, main, 0.12)} 100%)`
    : `radial-gradient(circle at 50% 45%, ${mix(main, "#ffffff", 0.14)} 0%, ${main} 45%, ${mix(main, "#000000", 0.3)} 100%)`;
  const box = (inset: number, width: number, opacity: number) => (
    <div style={{ position: "absolute", top: inset, left: inset, right: inset, bottom: inset, border: `${width}px solid ${line}`, opacity, display: "flex" }} />
  );

  const drawn = await new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", position: "relative", background }}>
        {box(28, 1.5, 0.5)}
        {box(40, 1, 0.28)}
        {MOTES.map(([x, y, r], i) => (
          <div key={i} style={{ position: "absolute", left: x, top: y, width: r * 2, height: r * 2, borderRadius: r, background: line, opacity: 0.55 }} />
        ))}
        {/* eslint-disable-next-line @next/next/no-img-element -- rendered by next/og */}
        <img src={svgSrc(markFrame(light ? line : "#E8D8BC", 480))} width={480} height={480} alt="" style={{ position: "absolute", left: 360, top: 75 }} />
        {/* eslint-disable-next-line @next/next/no-img-element -- rendered by next/og */}
        <img src={mark} width={330} height={330} alt="" style={{ objectFit: "contain" }} />
      </div>
    ),
    { width: 1200, height: 630 },
  ).arrayBuffer();
  if (bucket) {
    try {
      await bucket.put(key, drawn, { httpMetadata: { contentType: "image/png" } });
      const old = (await bucket.list({ prefix: linkPictures(invite) })).objects.map((o) => o.key).filter((k) => k !== key);
      if (old.length) await bucket.delete(old);
    } catch {
      // Not kept: the next request draws it again.
    }
  }
  return new Response(drawn, { headers: PNG });
}
