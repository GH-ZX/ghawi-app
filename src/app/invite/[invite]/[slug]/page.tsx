import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { Ended } from "@/components/invite/ended";
import { Invitation } from "@/components/invite/invitation";
import { LiveInvitation } from "@/components/invite/live";
import {
  addressee,
  audiencesFor,
  fillTemplate,
  GENERAL_SLUG,
  isEnded,
  isGuestSlug,
  isInviteFont,
  isInviteMetal,
  isInviteTheme,
  rsvpClosed,
  shownParties,
  tokenValue,
  type InviteConfig,
  type InviteGuest,
} from "@/lib/invite";
import { inviteAddress, inviteUrl } from "@/lib/invite-domains";
import { pictureVersion } from "@/lib/invite-mark";
import { type AdminEnv, getEnv } from "@/lib/admin-server";
import { REPLY_MARK, TEMPLATE_HEADER, TEMPLATE_SLUG, templateGuest } from "@/lib/invite-template";
import { imageVersions, inviteDb, inviteExists, isEditor, loadConfig, loadGuest, loadPhotos, loadRsvp, loadSong } from "@/lib/invite-server";

/*
 * Guests rarely reach this: the Worker keeps what it draws and answers with
 * that (lib/invite-edge.ts), asking again once anything it reads has changed.
 */
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ invite: string; slug: string }> };
type PageProps = Params & { searchParams: Promise<Record<string, string | string[] | undefined>> };

const PAPER: Record<InviteConfig["theme"], string> = {
  navy: "#F7F4EE",
  blush: "#FBF3F1",
  ivory: "#FAF6EC",
  terracotta: "#F7EFE6",
  white: "#FFFFFF",
  sage: "#F3F4EE",
};

type Found = { config: InviteConfig; guest: InviteGuest | null };

/**
 * Metadata, viewport and page all ask; one D1 round per request. A guest's
 * link opened at another invitation's address answers where it belongs.
 */
const resolve = cache(async (invite: string, slug: string): Promise<Found | { moved: string } | null> => {
  const db = await inviteDb();
  if (slug === GENERAL_SLUG) return (await inviteExists(db, invite)) ? { config: await loadConfig(db, invite), guest: null } : null;
  if (slug === TEMPLATE_SLUG) {
    const { ADMIN_SESSION_SECRET } = ((await getEnv()) ?? {}) as AdminEnv;
    const guest = await templateGuest(ADMIN_SESSION_SECRET, (await headers()).get(TEMPLATE_HEADER), invite);
    return guest && (await inviteExists(db, invite)) ? { config: await loadConfig(db, invite), guest } : null;
  }
  if (!isGuestSlug(slug)) return null;
  const guest = await loadGuest(db, slug);
  if (!guest) return null;
  if (guest.invite !== invite) return { moved: inviteUrl(guest.invite, guest.slug) };
  return { config: await loadConfig(db, invite), guest };
});

const found = (result: Awaited<ReturnType<typeof resolve>>): Found | null => (result && "config" in result ? result : null);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { invite, slug } = await params;
  const result = found(await resolve(invite, slug));
  if (!result) return { title: "دعوة غير موجودة", robots: { index: false, follow: false } };

  const { config, guest } = result;
  const fill = (line: string) => fillTemplate(line, config, { name: addressee(guest), site: inviteAddress(invite) });
  const title = fill(guest ? config.texts.shareGuestTitle : config.texts.shareTitle);
  const description =
    fill(config.texts.shareText) || [fill(config.invitationLine), tokenValue("date", config)].filter(Boolean).join(" · ");
  const image = `/invite/${invite}/og.png?v=${pictureVersion(config, await imageVersions(await inviteDb(), invite))}`;

  return {
    metadataBase: new URL(new URL(inviteUrl(invite)).origin),
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: {
      type: "website",
      siteName: inviteAddress(invite),
      title,
      description,
      url: inviteUrl(invite, guest?.slug),
      locale: "ar_SY",
      images: [{ url: image, width: 1200, height: 630, alt: title }],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
    icons: { icon: [{ url: `/invite/${invite}/tab.svg`, type: "image/svg+xml" }] },
    formatDetection: { telephone: false, date: false, address: false },
  };
}

export async function generateViewport({ params }: Params): Promise<Viewport> {
  const { invite, slug } = await params;
  const result = found(await resolve(invite, slug));
  const theme = result?.guest?.theme ?? result?.config.theme ?? "ivory";
  return { themeColor: PAPER[theme], colorScheme: "light dark" };
}

export default async function InvitePage({ params, searchParams }: PageProps) {
  const { invite, slug } = await params;
  // The editor previews a look before saving it: ?preview=1&theme=blush&font=kufi&metal=silver.
  const query = await searchParams;
  const preview = query.preview !== undefined;
  const result = await resolve(invite, slug);
  if (result && "moved" in result) redirect(result.moved);
  if (!result) notFound();

  const { guest } = result;
  // Look previews are cosmetic; the thank-you page and its photos before the
  // day is over, and the live preview, are for whoever may edit this invitation.
  const editor = preview && (query.ended !== undefined || query.live !== undefined) && (await isEditor(invite));
  const ownTheme = guest?.theme && guest.theme !== result.config.theme;
  const config: InviteConfig = {
    ...result.config,
    // A guest's own theme brings its own colours.
    style: ownTheme ? { ...result.config.style, main: "", trim: "" } : result.config.style,
    theme: preview && isInviteTheme(query.theme) ? query.theme : (guest?.theme ?? result.config.theme),
    font: preview && isInviteFont(query.font) ? query.font : result.config.font,
    metal: preview && isInviteMetal(query.metal) ? query.metal : result.config.metal,
  };

  const db = await inviteDb();
  const template = slug === TEMPLATE_SLUG;
  const [rsvp, versions, song] = await Promise.all([guest && !template ? loadRsvp(db, guest.id) : null, imageVersions(db, invite), loadSong(db, invite)]);
  const logoUrl = versions.logo ? `/api/invite/logo?invite=${invite}&v=${encodeURIComponent(versions.logo)}` : null;
  const songUrl = song ? `/api/invite/song?invite=${invite}&v=${song.version}` : null;
  const audiences = audiencesFor(guest ? shownParties(config, guest.parties) : null);
  const live = editor && query.live !== undefined;

  // After the day itself (or when the owner ends it): the thank-you page.
  if (!live && ((editor && query.ended !== undefined) || isEnded(config))) {
    const photos = config.galleryEnabled ? await loadPhotos(db, invite, audiences, "ended") : [];
    return <Ended config={config} logoUrl={logoUrl} photos={photos} slug={slug} />;
  }

  const photos = await loadPhotos(db, invite, audiences, "invite");
  const reply = template ? REPLY_MARK : rsvp ? JSON.stringify({ attending: rsvp.attending, message: rsvp.message }) : "";
  const props = { invite, config, guest, photos, reply, rsvpClosed: rsvpClosed(config), logoUrl, songUrl, slug };
  return live ? <LiveInvitation {...props} /> : <Invitation {...props} />;
}
