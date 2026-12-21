import type { ReactNode } from "react";
import { ArrowIcon, BellIcon, BotIcon, CardIcon, ChatIcon, ExternalIcon, GamepadIcon, SendIcon, ShieldIcon, StoreIcon, TelegramGlyph } from "@/components/icons";
import Image from "next/image";
import { CASE_SLUGS, type Dictionary, type Locale, type Project } from "@/lib/content";
import { mediaFolder } from "@/lib/media";
import type { PageContext } from "@/lib/site-content";
import { BotVideo } from "./bot-video";
import { Doors } from "./doors";
import { StoreShots } from "./store-shots";
import { Trust } from "./trust";

/** An outbound link that says so to screen readers. */
export function Out({
  href,
  className,
  children,
  newTab,
  track,
}: {
  href: string;
  className: string;
  children: ReactNode;
  newTab: string;
  track?: string;
}) {
  return (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer" data-track={track}>
      {children}
      <span className="sr-only"> {newTab}</span>
    </a>
  );
}

/** A button that scrolls to the form with its topic picked (see ContactForm). */
export function TopicLink({ topic, children, className = "btn btn--sm press", home = "" }: { topic: string; children: ReactNode; className?: string; home?: string }) {
  // On the home page the form is right there; elsewhere the topic rides in the URL.
  const href = home ? `${home}?topic=${encodeURIComponent(topic)}#contact` : "#contact";
  return (
    <a className={className} href={href} data-topic={topic} data-track={`cta-${topic || "contact"}`}>
      {children}
    </a>
  );
}

/**
 * One project, the size of the screen: its name set large, an arrow
 * to its story and its real screens. The panels stick, so the next one slides
 * over the last. The anchor sits outside: a stuck element can't be scrolled to.
 */
function Panel({ id, kind = "", mark, kicker, name, title, children, media }: {
  id: string;
  kind?: string;
  mark?: ReactNode;
  kicker?: string;
  name: string;
  title: string;
  children: ReactNode;
  media: ReactNode;
}) {
  return (
    <>
      <span id={id} className="deck__anchor" />
      <article className={`panel ${kind}`} aria-labelledby={`${id}-title`} data-move="" data-scroll="">
        <div className="panel__text">
          {mark}
          {kicker ? <p className="panel__kicker">{kicker}</p> : null}
          <h3 id={`${id}-title`} className="panel__name">
            {name}
          </h3>
          <p className="panel__line">{title}</p>
          {children}
        </div>
        <div className="panel__media">{media}</div>
      </article>
    </>
  );
}

/** The arrow into a case study. */
function Go({ slug, locale, label, name }: { slug: string; locale: Locale; label: string; name: string }) {
  if (!(CASE_SLUGS as readonly string[]).includes(slug)) return null;
  return (
    <a className="go press" href={`/${locale}/work/${slug}`} data-track={`case-${slug}`}>
      {label}
      <span className="sr-only">: {name}</span>
      <span className="go__arrow" aria-hidden="true">
        <ArrowIcon size={22} />
      </span>
    </a>
  );
}

export function Work({ ctx }: { ctx: PageContext }) {
  const { t, locale } = ctx;
  const { store, work, bot } = t;
  // The short names on the wall are the ones to set large.
  const short = (id: string, fallback: string) => work.glance.find((item) => item.href === `#${id}`)?.name ?? fallback;
  const go = (slug: string, name: string) => <Go slug={slug} locale={locale} label={t.ui.caseStudy} name={name} />;
  const botName = short("store-bot", bot.kicker);

  return (
    <section id="work" className="section section--work" aria-labelledby="work-title">
      <div className="shell">
        <h2 id="work-title" className="section__title section__title--big" data-move="">
          {work.title}
        </h2>
      </div>

      <div className="deck">
        <Panel id="gh-store" kind="panel--main" name={store.name} title={store.title} media={<StoreShots shots={store.shots} locale={locale} />}>
          <Doors ctx={ctx} />
          <div className="panel__go">{go("gh-store", store.name)}</div>
        </Panel>

        <Panel
          id="store-bot"
          kind="panel--bot"
          mark={
            <span className="panel__telegram" aria-hidden="true">
              <TelegramGlyph size={46} />
            </span>
          }
          kicker={bot.kicker}
          name={botName}
          title={bot.title}
          media={
            <>
              <Wallpaper />
              <BotMedia bot={bot} locale={locale} />
            </>
          }
        >
          <div className="panel__go">
            {go("store-bot", botName)}
            {bot.cta.label ? (
              <TopicLink topic={bot.cta.topic} className="panel__link">
                {bot.cta.label}
              </TopicLink>
            ) : null}
          </div>
        </Panel>

        {t.projects.map((project) => {
          const name = short(project.id, project.name);
          return (
            <Panel key={project.id} id={project.id} name={name} title={project.title} media={<StorefrontShots project={project} locale={locale} />}>
              <div className="panel__go">
                {go(project.id, name)}
                {project.links.slice(0, 1).map((link) => (
                  <Out key={link.href} href={link.href} newTab={t.ui.newTab} className="panel__link">
                    {link.label}
                    <ExternalIcon size={15} />
                  </Out>
                ))}
              </div>
            </Panel>
          );
        })}

        <ContactPages cards={t.cards} />
      </div>

      <Trust ctx={ctx} />
    </section>
  );
}

/** Telegram's chat wallpaper, drawn with what the bot sells and does. */
function Wallpaper() {
  const icons = [BotIcon, CardIcon, SendIcon, GamepadIcon, StoreIcon, BellIcon, ShieldIcon, ChatIcon];
  return (
    <div className="wallpaper" aria-hidden="true">
      {Array.from({ length: 48 }, (_, i) => {
        const Icon = icons[(i * 3 + Math.floor(i / 8)) % icons.length];
        return (
          <span key={i} style={{ rotate: `${((i * 47) % 50) - 25}deg` }}>
            <Icon size={30} />
          </span>
        );
      })}
    </div>
  );
}

/**
 * Contact pages with a QR for business owners, shown by desk cards in the
 * themes of pages I've made, redrawn with my own details (no client names).
 */
function ContactPages({ cards }: { cards: Dictionary["cards"] }) {
  const shots = cards.shots.filter((shot) => shot.id).slice(0, 2);
  if (!cards.title || !shots.length) return null;
  return (
    <Panel
      id="contact-pages"
      kind="panel--cards"
      name={cards.title}
      title={cards.lead}
      media={shots.map((shot) => (
        <Image key={shot.id} className="desk-card" src={`/media/cards/${shot.id}.webp`} alt={shot.alt} width={760} height={1078} sizes="(max-width: 899px) 42vw, 320px" />
      ))}
    >
      {cards.cta.label ? (
        <div className="panel__go">
          <a className="go press" href="#contact" data-topic={cards.cta.topic} data-track={`cta-${cards.cta.topic || "contact"}`}>
            {cards.cta.label}
            <span className="go__arrow" aria-hidden="true">
              <ArrowIcon size={22} />
            </span>
          </a>
        </div>
      ) : null}
    </Panel>
  );
}

/** Real screens of a live store, shown without its name or logo (public/media/<id>). */
export function StorefrontShots({ project, locale }: { project: Project; locale: Locale }) {
  const src = (kind: string) => `${mediaFolder(project.id)}/${kind}-${locale}.webp`;
  return (
    <div className="shots shots--card" dir="ltr">
      <figure className="browser-shot">
        <div className="browser-shot__bar" aria-hidden="true">
          {project.shots.bar}
        </div>
        <Image src={src("desktop")} alt={project.shots.desktop} width={2000} height={1250} sizes="(max-width: 900px) 92vw, 62vw" />
      </figure>
      <figure className="phone-shot">
        <Image src={src("mobile")} alt={project.shots.mobile} width={780} height={1688} sizes="(max-width: 640px) 30vw, 220px" />
      </figure>
    </div>
  );
}

/** A project's third real screen, on its case study (public/media/<id>/more-<lang>.webp). */
export function MoreShot({ project, locale }: { project: Project; locale: Locale }) {
  if (!project.shots.more) return null;
  return (
    <div className="shots shots--more" dir="ltr">
      <figure className="browser-shot">
        <div className="browser-shot__bar" aria-hidden="true">
          {project.shots.bar}
        </div>
        <Image
          src={`${mediaFolder(project.id)}/more-${locale}.webp`}
          alt={project.shots.more}
          width={2000}
          height={1250}
          sizes="(max-width: 1000px) 92vw, 920px"
        />
      </figure>
    </div>
  );
}

/** More real screens of a project, on its case study (public/media/<id>/gallery-<n>.webp). */
export function ShotGallery({ project }: { project: Project }) {
  if (!project.shots.gallery.length) return null;
  return (
    <ul className="gallery">
      {project.shots.gallery.map((caption, index) => {
        const src = `${mediaFolder(project.id)}/gallery-${index + 1}.webp`;
        return (
          <li key={src}>
            <figure className="gallery__item">
              <a className="gallery__shot browser-shot" href={src} target="_blank" rel="noopener noreferrer" dir="ltr">
                <span className="browser-shot__bar" aria-hidden="true">
                  {project.shots.bar}
                </span>
                <Image src={src} alt={caption} width={2000} height={1250} sizes="(max-width: 760px) 92vw, (max-width: 1100px) 46vw, 540px" />
              </a>
              <figcaption>{caption}</figcaption>
            </figure>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * A store bot built for a client, shown without the client's name: the real
 * order flow on video in the middle, two real screens either side.
 */
export function BotMedia({ bot, locale }: { bot: Dictionary["bot"]; locale: Locale }) {
  const still = (n: number) => `/media/bot/${locale}-${n}.webp`;
  return (
    <div className="botcase__media" dir="ltr">
      <figure className="botcase__phone botcase__phone--side botcase__phone--start">
        <Image src={still(2)} alt={bot.stills[1] ?? ""} width={600} height={1239} sizes="200px" />
      </figure>
      <figure className="botcase__phone botcase__phone--main">
        <BotVideo src={`/media/bot/demo-${locale}.mp4`} poster={still(1)} label={bot.video} />
      </figure>
      <figure className="botcase__phone botcase__phone--side botcase__phone--end">
        <Image src={still(3)} alt={bot.stills[2] ?? ""} width={600} height={1239} sizes="200px" />
      </figure>
    </div>
  );
}
