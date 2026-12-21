import Image from "next/image";
import type { ReactNode } from "react";
import { TelegramGlyph, WhatsAppGlyph } from "@/components/icons";
import { handleOf, withProducts, type PageContext } from "@/lib/site-content";

/** The title with its accent phrase wrapped, wherever the phrase falls. */
function Title({ title, accent }: { title: string; accent: string }) {
  const at = accent ? title.indexOf(accent) : -1;
  if (at < 0) return <>{title}</>;
  return (
    <>
      {title.slice(0, at)}
      <em>{accent}</em>
      {title.slice(at + accent.length)}
    </>
  );
}

export function Hero({ ctx }: { ctx: PageContext }) {
  const { t, links, settings, urls, products } = ctx;
  const { hero } = t;
  // Rounded down to the ten, so the claim stays true as the catalogue moves.
  const shown = products >= 10 ? Math.floor(products / 10) * 10 : 0;
  const productsValue = withProducts(hero.productsCard.value, shown);

  // The second button goes straight to a chat when it can: most clients would rather message than fill a form.
  // A channel with no handle in Admin → Basics falls back to the contact form.
  const wanted = settings.heroChannel;
  const channel = (wanted === "telegram" && !urls.telegram) || (wanted === "whatsapp" && !urls.whatsapp) ? "contact" : wanted;
  const second =
    channel === "telegram"
      ? { href: urls.telegram, icon: <TelegramGlyph />, external: true }
      : channel === "whatsapp"
        ? { href: urls.whatsapp, icon: <WhatsAppGlyph />, external: true }
        : { href: "#contact", icon: null, external: false };

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="shell hero__grid">
        <div className="hero__text">
          <h1 id="hero-title" className="hero__title">
            <Title title={hero.title} accent={hero.titleAccent} />
          </h1>
          <p className="hero__lead">{hero.lead}</p>
          <div className="hero__actions">
            <a className="btn press" href="#work">
              {hero.primary}
            </a>
            <a
              className="btn btn--ghost press"
              href={second.href}
              data-track={`hero-${channel}`}
              {...(second.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            >
              {second.icon}
              {hero.secondary[channel]}
            </a>
          </div>
          {hero.bot ? (
            <a className="hero__bot" href={links.storeBot} target="_blank" rel="noopener noreferrer" data-track="hero-bot">
              {hero.bot} <bdi dir="ltr">{handleOf(links.storeBot)}</bdi>
              <span className="sr-only"> {t.ui.newTab}</span>
            </a>
          ) : null}
          {hero.facts.length ? (
            <ul className="hero__facts">
              {hero.facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          ) : null}
        </div>
        <Phones ctx={ctx} />
      </div>

      {/* What used to float around the hero, as one line of the ledger. */}
      <div className="shell">
        <ul className="tally">
          <li>
            <strong className="tally__status">
              <span className={`status-dot status-dot--${settings.availability}`} aria-hidden="true" />
              {hero.status}
            </strong>
            {hero.proof ? <span>{hero.proof}</span> : null}
          </li>
          {productsValue ? (
            <li>
              <strong>
                <bdi dir="ltr">{productsValue}</bdi>
              </strong>
              <span>{hero.productsCard.label}</span>
            </li>
          ) : null}
          <li>
            <strong>{hero.languageCard.value}</strong>
            <span>{hero.languageCard.label}</span>
          </li>
          <li>
            <strong>
              <a href={links.store} target="_blank" rel="noopener noreferrer" data-track="hero-store">
                {hero.liveChip}
                <span className="sr-only"> {t.ui.newTab}</span>
              </a>
            </strong>
            <span>
              <bdi dir="ltr">{links.store.replace(/^https?:\/\/|\/+$/g, "")}</bdi>
            </span>
          </li>
        </ul>
      </div>
    </section>
  );
}

/** Three things he built, on the phones people use them on: a client's shop, GH Store, a store bot. */
function Phones({ ctx }: { ctx: PageContext }) {
  const { t, locale } = ctx;
  const stori = t.projects.find((project) => project.id === "stori");
  const sizes = "(max-width: 959px) 31vw, 190px";

  return (
    <div className="phones" dir="ltr">
      {stori ? (
        <Phone href="#stori">
          <Image src={`/media/stori/mobile-${locale}.webp`} alt={stori.shots.mobile} width={780} height={1688} sizes={sizes} loading="eager" />
        </Phone>
      ) : null}
      <Phone href="#gh-store">
        {(["light", "dark"] as const).map((mode) => (
          <span key={mode} className={`shot-swap when-${mode}`}>
            {/* Lazy on purpose: the half the mode hides never loads. */}
            <Image src={`/media/store/mobile-${locale}-${mode}.webp`} alt={t.store.shots.mobile} width={780} height={1688} sizes={sizes} fetchPriority="high" />
          </span>
        ))}
      </Phone>
      <Phone href="#store-bot" framed>
        <Image src={`/media/bot/${locale}-2.webp`} alt={t.bot.stills[1] ?? ""} width={600} height={1239} sizes={sizes} loading="eager" />
      </Phone>
    </div>
  );
}

/** `framed`: the screenshot already has its phone around it. */
function Phone({ href, framed = false, children }: { href: string; framed?: boolean; children: ReactNode }) {
  return (
    <a className={framed ? "phone phone--framed" : "phone"} href={href}>
      {children}
    </a>
  );
}
