import { SocialPage, type SocialLink } from "@/components/social/social-page";
import { contactUrls, channelValue, handleOf } from "@/lib/site-content";
import { getSiteContent } from "@/lib/site-server";
import { qrSvg } from "@/lib/qr-art";

/*
 * Everything here comes from the site's content (Admin → Site): the handles
 * from Basics, the words and the order from "Social page", the store's links
 * from "GH Store links". Editing any of them changes this page with no deploy.
 */
export default async function Social() {
  const content = await getSiteContent();
  const { profile, links, settings, ar, en } = content;
  const urlsAr = contactUrls(profile, ar.contact.whatsappText);
  const urlsEn = contactUrls(profile, en.contact.whatsappText);

  const hrefOf = (id: string, urls: typeof urlsAr) =>
    id === "email" ? (profile.email ? urls.email : "") : id in urls ? urls[id as keyof typeof urls] : "";
  const valueOf = (id: string) => (id === "email" ? profile.email : channelValue(id, profile));

  // The Arabic list sets the order; each item takes its English words by id.
  const channels: SocialLink[] = ar.social.links
    .map((item) => {
      const twin = en.social.links.find((other) => other.id === item.id);
      return {
        id: item.id,
        label: { ar: item.label, en: twin?.label || item.label },
        note: { ar: item.note, en: twin?.note ?? "" },
        value: valueOf(item.id),
        href: { ar: hrefOf(item.id, urlsAr), en: hrefOf(item.id, urlsEn) },
      };
    })
    .filter((link) => link.value && link.href.ar);

  const host = (url: string) => {
    try {
      return new URL(url).host.replace(/^www\./, "");
    } catch {
      return url;
    }
  };
  const store: SocialLink[] = [
    { id: "store", url: links.store, label: "site" as const, value: host(links.store) },
    { id: "bot", url: links.storeBot, label: "bot" as const, value: handleOf(links.storeBot) },
    { id: "channel", url: links.storeChannel, label: "channel" as const, value: handleOf(links.storeChannel) },
  ]
    .filter((item) => item.url)
    .map((item) => ({
      id: item.id,
      label: { ar: ar.social.store[item.label], en: en.social.store[item.label] },
      note: { ar: "", en: "" },
      value: item.value,
      href: { ar: item.url, en: item.url },
    }));

  // The payment code always sits on white with a dark ink, whatever the page's
  // mode: wallet scanners read dark-on-light far more reliably than inverted.
  const payQr = profile.shamcash
    ? qrSvg(profile.shamcash, {
        ink: "#10131A",
        eye: "var(--accent)",
        bg: "#FFFFFF",
        logo: { g: "var(--accent)", h: "#10131A", dot: "var(--accent)", plate: "#FFFFFF" },
        title: `ShamCash · ${profile.shamcash}`,
      })
    : "";

  return (
    <SocialPage
      name={{ ar: profile.nameAr || profile.name, en: profile.name }}
      tagline={{ ar: ar.social.tagline, en: en.social.tagline }}
      status={{ ar: ar.hero.status, en: en.hero.status }}
      availability={settings.availability}
      channelsTitle={{ ar: ar.social.channelsTitle, en: en.social.channelsTitle }}
      channels={channels}
      storeTitle={{ ar: ar.social.storeTitle, en: en.social.storeTitle }}
      store={store}
      pay={
        profile.shamcash
          ? {
              address: profile.shamcash,
              qr: payQr,
              title: { ar: ar.social.payTitle, en: en.social.payTitle },
              name: { ar: ar.social.payName, en: en.social.payName },
              note: { ar: ar.social.payNote, en: en.social.payNote },
              label: { ar: ar.social.payAddress, en: en.social.payAddress },
            }
          : null
      }
      words={{
        copy: { ar: ar.social.copy, en: en.social.copy },
        copied: { ar: ar.social.copied, en: en.social.copied },
        saveQr: { ar: ar.social.saveQr, en: en.social.saveQr },
        share: { ar: ar.social.share, en: en.social.share },
        shared: { ar: ar.social.shared, en: en.social.shared },
        saveContact: { ar: ar.social.saveContact, en: en.social.saveContact },
        site: { ar: ar.social.site, en: en.social.site },
        newTab: { ar: ar.ui.newTab, en: en.ui.newTab },
        toLight: { ar: ar.ui.toLight, en: en.ui.toLight },
        toDark: { ar: ar.ui.toDark, en: en.ui.toDark },
        title: { ar: ar.social.title, en: en.social.title },
      }}
    />
  );
}
