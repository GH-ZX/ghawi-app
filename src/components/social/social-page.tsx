import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { ArrowIcon, BotIcon, ChannelMark, ContactAddIcon, isChannelMarkId, MailIcon, StoreIcon } from "@/components/icons";
import { Logo } from "@/components/logo";
import type { Availability } from "@/lib/content";
import { mediaFolder } from "@/lib/media";
import { LangSwitch, ModeSwitch, PayActions, ShareButton, SocialTrack } from "./social-client";
import { T, type Pair } from "./text";

export type { Pair };

export type SocialLink = {
  id: string;
  label: Pair;
  value: string;
  /** WhatsApp's link carries a greeting in the reader's language. */
  href: Pair;
};

export type PayInfo = { address: string; qr: string; title: Pair; name: Pair; note: Pair; label: Pair };

export type SocialWords = Record<
  "copy" | "copied" | "saveQr" | "share" | "shared" | "saveContact" | "site" | "newTab" | "toLight" | "toDark" | "title",
  Pair
>;

const STORE_ICON: Record<string, ReactNode> = {
  store: <StoreIcon size={26} />,
  bot: <BotIcon size={26} />,
  channel: <ChannelMark id="telegram" size={48} />,
  email: <MailIcon size={24} />,
};

/** The cover's columns: a product's phone, and a second one where there is height for it. */
const COVER: { id: string; screens: ((lang: "ar" | "en") => string)[] }[] = [
  { id: "stori", screens: [(lang) => `${mediaFolder("stori")}/mobile-${lang}.webp`, (lang) => `/media/store/mobile-${lang}-dark.webp`] },
  { id: "gh-cash", screens: [(lang) => `${mediaFolder("gh-cash")}/mobile-${lang}.webp`, (lang) => `${mediaFolder("storefront")}/mobile-${lang}.webp`] },
  { id: "net", screens: [(lang) => `${mediaFolder("net")}/mobile-${lang}.webp`, (lang) => `/media/store/mobile-${lang}-light.webp`] },
];

/** What he builds, before a word is read: live products on the accent. Leads to ghawi.app. */
function Cover({ label }: { label: Pair }) {
  return (
    <Link className="sl-cover" href="/" prefetch={false} data-track="social-cover">
      {COVER.map(({ id, screens }, index) => (
        <span key={id} className="sl-cover__col" style={{ "--i": index } as CSSProperties}>
          <span className="sl-cover__phones">
            {screens.map((src) => (
              <span key={src("en")} className="sl-cover__phone">
                {(["ar", "en"] as const).map((lang) => (
                  // Lazy on purpose: what's hidden (the other language, the second phone) never loads.
                  <span key={lang} data-l={lang}>
                    <Image src={src(lang)} alt="" width={780} height={1688} sizes="(min-width: 960px) 17vw, 30vw" />
                  </span>
                ))}
              </span>
            ))}
          </span>
        </span>
      ))}
      <span className="sr-only">
        <T t={label} />
      </span>
    </Link>
  );
}

/** What every link here shares: both languages' addresses, a new tab and its count. */
function linkProps(link: SocialLink, group: string) {
  return {
    href: link.href.ar,
    "data-href-ar": link.href.ar,
    "data-href-en": link.href.en,
    "data-track": `social-${group}${link.id}`,
    ...(link.href.ar.startsWith("mailto:") ? {} : { target: "_blank", rel: "noopener noreferrer" }),
  };
}

function NewTab({ link, words }: { link: SocialLink; words: SocialWords }) {
  if (link.href.ar.startsWith("mailto:")) return null;
  return (
    <span className="sr-only">
      {" "}
      <T t={words.newTab} />
    </span>
  );
}

/** One way to reach him: a big button with the app's own mark. */
function LinkButton({ link, words, group }: { link: SocialLink; words: SocialWords; group: string }) {
  return (
    <li>
      <a className={`sl-link sl-link--${link.id}`} {...linkProps(link, group)}>
        <span className="sl-link__icon" aria-hidden="true">
          {isChannelMarkId(link.id) ? <ChannelMark id={link.id} size={48} /> : STORE_ICON[link.id]}
        </span>
        <span className="sl-link__main">
          <strong>
            <T t={link.label} />
          </strong>
          <bdi dir="ltr">{link.value}</bdi>
        </span>
        <NewTab link={link} words={words} />
      </a>
    </li>
  );
}

/** GH Store as a picture you can walk into. */
function StoreCard({ link, title, words }: { link: SocialLink; title: Pair; words: SocialWords }) {
  return (
    <a className="sl-shop" {...linkProps(link, "store-")}>
      <span className="sl-shop__shot" aria-hidden="true">
        {(["ar", "en"] as const).map((lang) => (
          <span key={lang} data-l={lang}>
            {(["light", "dark"] as const).map((mode) => (
              <span key={mode} className={`when-${mode}`}>
                <Image src={`/media/store/desktop-${lang}-${mode}.webp`} alt="" width={2000} height={1250} sizes="(max-width: 520px) 130vw, 660px" />
              </span>
            ))}
          </span>
        ))}
      </span>
      <span className="sl-shop__bar">
        <span className="sl-link__main">
          <strong>
            <T t={title} />
          </strong>
          <bdi dir="ltr">{link.value}</bdi>
        </span>
        <span className="sl-shop__go" aria-hidden="true">
          <ArrowIcon size={24} />
        </span>
      </span>
      <NewTab link={link} words={words} />
    </a>
  );
}

export function SocialPage(props: {
  name: Pair;
  tagline: Pair;
  status: Pair;
  availability: Availability;
  channelsTitle: Pair;
  channels: SocialLink[];
  storeTitle: Pair;
  store: SocialLink[];
  pay: PayInfo | null;
  words: SocialWords;
}) {
  const { name, tagline, status, availability, channelsTitle, channels, storeTitle, store, pay, words } = props;

  const shop = store.find((link) => link.id === "store");
  const storeLinks = store.filter((link) => link !== shop);

  return (
    <div className="sl">
      <header className="sl-bar">
        <LangSwitch />
        <ModeSwitch toLight={words.toLight} toDark={words.toDark} />
      </header>

      <Cover label={words.site} />

      <main className="sl-main">
        <section className="sl-hero" aria-labelledby="sl-name">
          <h1 id="sl-name" className="sl-name">
            <T t={name} />
          </h1>
          <p className="sl-tagline">
            <T t={tagline} />
          </p>
          {status.ar || status.en ? (
            <span className={`sl-status sl-status--${availability}`}>
              <span className="sl-status__dot" aria-hidden="true" />
              <T t={status} />
            </span>
          ) : null}

          <div className="sl-actions">
            <a className="sl-chip press" href="/social/contact.vcf" download="GH-Ahmed-Ghawi.vcf" data-track="social-save-contact">
              <ContactAddIcon size={17} />
              <T t={words.saveContact} />
            </a>
            <ShareButton share={words.share} shared={words.shared} title={words.title} />
          </div>
        </section>

        {channels.length ? (
          <section aria-labelledby="sl-channels">
            <h2 id="sl-channels" className="sl-heading">
              <T t={channelsTitle} />
            </h2>
            <ul className="sl-list">
              {channels.map((link) => (
                <LinkButton key={link.id} link={link} words={words} group="" />
              ))}
            </ul>
          </section>
        ) : null}

        {store.length ? (
          <section aria-labelledby="sl-store">
            <h2 id="sl-store" className="sl-heading">
              <T t={storeTitle} />
            </h2>
            {shop ? <StoreCard link={shop} title={shop.label} words={words} /> : null}
            {storeLinks.length ? (
              <ul className="sl-list sl-list--store">
                {storeLinks.map((link) => (
                  <LinkButton key={link.id} link={link} words={words} group="store-" />
                ))}
              </ul>
            ) : null}
          </section>
        ) : null}

        {pay ? (
          <section className="sl-pay" aria-labelledby="sl-pay">
            <h2 id="sl-pay" className="sl-heading">
              <T t={pay.title} />
            </h2>
            <div className="sl-pay__card">
              <div className="sl-pay__head">
                <span className="sl-pay__name">
                  <T t={pay.name} />
                </span>
                <p className="sl-pay__note">
                  <T t={pay.note} />
                </p>
              </div>
              <div className="sl-qr">
                <div className="sl-qr__code" id="sl-pay-qr" dangerouslySetInnerHTML={{ __html: pay.qr }} />
              </div>
              <div className="sl-pay__address">
                <span className="sl-pay__label">
                  <T t={pay.label} />
                </span>
                <code className="sl-pay__value" dir="ltr">
                  {pay.address.match(/.{1,8}/g)?.join(" ")}
                </code>
              </div>
              <PayActions address={pay.address} copy={words.copy} copied={words.copied} saveQr={words.saveQr} />
            </div>
          </section>
        ) : null}

        <footer className="sl-foot">
          <Link href="/" prefetch={false} data-track="social-site">
            <Logo height={14} label="GH." />
            <span>
              <T t={words.site} />
            </span>
          </Link>
        </footer>
      </main>

      <SocialTrack />
    </div>
  );
}
