import { inviteDb, loadConfig, readData } from "@/lib/invite-server";
import { THEME_SWATCHES } from "@/lib/invite";
import { logoSrc, parseLogo, ringsMark, svgSrc, tintLogo } from "@/lib/invite-mark";

export const dynamic = "force-dynamic";

/** The invitation's browser-tab icon: its mark on a disc of the theme's main colour. */
export async function GET(_: Request, { params }: { params: Promise<{ invite: string }> }) {
  const { invite } = await params;
  const db = await inviteDb();
  const [config, row] = await Promise.all([loadConfig(db, invite), readData(db, invite, "logo")]);
  const [paper, main] = THEME_SWATCHES[config.theme];
  const logo = parseLogo(row?.value);
  const tinted = config.logoTint && logo ? tintLogo(logo, "#FAF6EC") : null;
  // A picture that can't be recoloured keeps its colours, on the theme's paper.
  const mark = tinted ? svgSrc(tinted) : logo ? logoSrc(logo) : svgSrc(ringsMark("#FAF6EC"));
  const disc = logo && !tinted ? paper : main;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><circle cx="120" cy="120" r="118" fill="${disc}"/>` +
    `<image href="${mark.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}" x="35" y="35" width="170" height="170"/></svg>`;
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=3600",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
