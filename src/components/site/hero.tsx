import Image from "next/image";
import { ArrowDownIcon, TelegramGlyph, WhatsAppGlyph } from "@/components/icons";
import { mediaFolder } from "@/lib/media";
import type { PageContext } from "@/lib/site-content";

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
  const { t, settings, urls } = ctx;
  const { hero } = t;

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
      <div className="shell hero__top">
        <h1 id="hero-title" className="hero__title">
          <Title title={hero.title} accent={hero.titleAccent} />
        </h1>
        <div className="hero__side">
          <p className="hero__status">
            <span className={`status-dot status-dot--${settings.availability}`} aria-hidden="true" />
            {hero.status}
          </p>
          <div className="hero__actions">
            <a
              className="btn press"
              href={second.href}
              data-track={`hero-${channel}`}
              {...(second.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            >
              {second.icon}
              {hero.secondary[channel]}
            </a>
            <a className="btn btn--ghost press" href="#work">
              {hero.primary}
            </a>
          </div>
        </div>
      </div>
      <Wall ctx={ctx} />
    </section>
  );
}

/** The phone screen each product shows on the wall; the bot's already has its phone around it. */
function screenOf(id: string, { t, locale }: PageContext) {
  if (id === "store-bot") return { src: `/media/bot/${locale}-2.webp`, alt: t.bot.stills[1] ?? "", framed: true };
  const project = t.projects.find((item) => item.id === id);
  return project ? { src: `${mediaFolder(id)}/mobile-${locale}.webp`, alt: project.shots.mobile, framed: false } : null;
}

/**
 * Everything he built, side by side: one column per product in its own colour,
 * a real screen in each, leading to it further down. The list and its order are
 * Work → Glance in the admin; an entry with no screen is left out.
 */
function Wall({ ctx }: { ctx: PageContext }) {
  const { t, locale } = ctx;
  const sizes = "(max-width: 899px) 38vw, 210px";
  return (
    <ul className="wall" data-scroll="">
      {t.work.glance.map((item, index) => {
        const id = item.href.replace(/^#/, "");
        const screen = screenOf(id, ctx);
        if (id !== "gh-store" && !screen) return null;
        return (
          <li key={item.href + item.name} className={id === "gh-store" ? "is-main" : undefined}>
            <a href={item.href}>
              <span className="wall__head">
                <strong>{item.name}</strong>
                <span className="wall__arrow" aria-hidden="true">
                  <ArrowDownIcon size={18} />
                </span>
                <span className="wall__line">{item.line}</span>
              </span>
              <span className={screen?.framed ? "phone phone--framed" : "phone"} dir="ltr">
                {screen ? (
                  <Image src={screen.src} alt={screen.alt} width={780} height={screen.framed ? 1611 : 1688} sizes={sizes} loading={index < 4 ? "eager" : "lazy"} />
                ) : (
                  (["light", "dark"] as const).map((mode) => (
                    <span key={mode} className={`shot-swap when-${mode}`}>
                      {/* Lazy on purpose: the half the mode hides never loads. */}
                      <Image src={`/media/store/mobile-${locale}-${mode}.webp`} alt={t.store.shots.mobile} width={780} height={1688} sizes={sizes} fetchPriority="high" />
                    </span>
                  ))
                )}
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
