import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { BotIcon, ChannelMark, ChevronIcon, ContactAddIcon, isChannelMarkId, MailIcon, StoreIcon, TelegramGlyph } from "@/components/icons";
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
  store: <StoreIcon size={22} />,
  bot: <BotIcon size={22} />,
  channel: <TelegramGlyph size={20} />,
};

function Mark({ id }: { id: string }) {
  if (isChannelMarkId(id)) return <ChannelMark id={id} size={44} />;
  if (id === "email")
    return (
      <span className="sl-tile" aria-hidden="true">
        <MailIcon size={21} />
      </span>
    );
  return (
    <span className="sl-tile" aria-hidden="true">
      {STORE_ICON[id]}
    </span>
  );
}

/** What he builds, before a word is read: live products in their own colours. Leads to ghawi.app. */
function Cover({ label }: { label: Pair }) {
  return (
    <Link className="sl-cover" href="/" prefetch={false} data-track="social-cover">
      {["stori", "gh-cash", "net", "storefront"].map((id) => (
        <span key={id} className="sl-cover__col" style={{ "--tone": `var(--tone-${id})` } as CSSProperties}>
          {(["ar", "en"] as const).map((lang) => (
            // Lazy on purpose: the language that's hidden never loads.
            <span key={lang} data-l={lang}>
              <Image src={`${mediaFolder(id)}/mobile-${lang}.webp`} alt="" width={780} height={1688} sizes="110px" />
            </span>
          ))}
        </span>
      ))}
      <span className="sr-only">
        <T t={label} />
      </span>
    </Link>
  );
}

function LinkRow({ link, newTab, group }: { link: SocialLink; newTab: Pair; group: string }) {
  const external = !link.href.ar.startsWith("mailto:");
  return (
    <li>
      <a
        className="sl-link press"
        href={link.href.ar}
        data-href-ar={link.href.ar}
        data-href-en={link.href.en}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        data-track={`social-${group}${link.id}`}
      >
        <Mark id={link.id} />
        <span className="sl-link__main">
          <span className="sl-link__title">
            <T t={link.label} />
          </span>
          <span className="sl-link__meta">
            <bdi dir="ltr">{link.value}</bdi>
          </span>
        </span>
        <ChevronIcon className="sl-link__chev flip-rtl" size={18} />
        {external ? (
          <span className="sr-only">
            {" "}
            <T t={newTab} />
          </span>
        ) : null}
      </a>
    </li>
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

  return (
    <div className="sl">
      <header className="sl-bar">
        <LangSwitch />
        <ModeSwitch toLight={words.toLight} toDark={words.toDark} />
      </header>

      <main className="sl-main">
        <Cover label={words.site} />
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
          <section className="sl-section" aria-labelledby="sl-channels">
            <h2 id="sl-channels" className="sl-heading">
              <T t={channelsTitle} />
            </h2>
            <ul className="sl-list">
              {channels.map((link) => (
                <LinkRow key={link.id} link={link} newTab={words.newTab} group="" />
              ))}
            </ul>
          </section>
        ) : null}

        {store.length ? (
          <section className="sl-section" aria-labelledby="sl-store">
            <h2 id="sl-store" className="sl-heading">
              <T t={storeTitle} />
            </h2>
            <ul className="sl-list">
              {store.map((link) => (
                <LinkRow key={link.id} link={link} newTab={words.newTab} group="store-" />
              ))}
            </ul>
          </section>
        ) : null}

        {pay ? (
          <section className="sl-section sl-pay" aria-labelledby="sl-pay">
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
      </main>

      <footer className="sl-foot">
        <Link href="/" prefetch={false} data-track="social-site">
          <Logo height={14} label="GH." />
          <span>
            <T t={words.site} />
          </span>
        </Link>
      </footer>

      <SocialTrack />
    </div>
  );
}
