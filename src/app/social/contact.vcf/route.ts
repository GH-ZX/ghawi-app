import { SITE_URL } from "@/lib/content";
import { contactUrls } from "@/lib/site-content";
import { getSiteContent } from "@/lib/site-server";

/*
 * GET /social/contact.vcf — "Save contact" on /social. A vCard 3.0 (the one
 * every phone's contacts app reads) built from Admin → Site → Basics.
 */

export const dynamic = "force-dynamic";

/** vCard text values escape \ , ; and newlines. */
const esc = (value: string) => value.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, "\\n");

export async function GET() {
  const { profile, links } = await getSiteContent();
  const urls = contactUrls(profile);
  const [first, ...rest] = profile.name.split(" ");
  const phone = profile.whatsapp.replace(/[^\d+]/g, "");

  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${esc(rest.join(" "))};${esc(first ?? "")};;;`,
    `FN:${esc(profile.name)}`,
    profile.nameAr ? `NICKNAME:${esc(profile.nameAr)}` : "",
    "ORG:GH.",
    phone ? `TEL;TYPE=CELL:${phone}` : "",
    profile.email ? `EMAIL;TYPE=INTERNET:${esc(profile.email)}` : "",
    `URL:${SITE_URL}/social`,
    links.store ? `URL:${esc(links.store)}` : "",
    profile.telegram ? `X-SOCIALPROFILE;TYPE=telegram:${urls.telegram}` : "",
    profile.instagram ? `X-SOCIALPROFILE;TYPE=instagram:${urls.instagram}` : "",
    profile.facebook ? `X-SOCIALPROFILE;TYPE=facebook:${urls.facebook}` : "",
    "END:VCARD",
  ].filter(Boolean);

  return new Response(`${lines.join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": 'attachment; filename="GH-Ahmed-Ghawi.vcf"',
      "Cache-Control": "public, max-age=300",
    },
  });
}
