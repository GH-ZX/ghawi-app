import type { CSSProperties, ReactNode } from "react";
import { ArrowIcon, ExternalIcon } from "@/components/icons";
import Image from "next/image";
import { CASE_SLUGS, type Dictionary, type Locale, type Project } from "@/lib/content";
import { mediaFolder } from "@/lib/media";
import { withProducts, type PageContext } from "@/lib/site-content";
import { BotVideo } from "./bot-video";
import { StoreShots } from "./store-shots";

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

/** "Read the case study", for the showcases that have one. */
function CaseLink({ slug, locale, label }: { slug: string; locale: Locale; label: string }) {
  if (!(CASE_SLUGS as readonly string[]).includes(slug)) return null;
  return (
    <a className="case-link" href={`/${locale}/work/${slug}`} data-track={`case-${slug}`}>
      {label}
      <ArrowIcon size={15} />
    </a>
  );
}

/** The flat colour behind a project's screens (styles/tones.css). */
const tone = (id: string) => ({ "--tone": `var(--tone-${id}, var(--tone-plain))` }) as CSSProperties;

/**
 * One project: its real screens on its own colour, then a name, a line and
 * where to go. The rest of the story is on the case study.
 */
function Show({ id, name, title, wide = false, locale, caseLabel, links, visual }: {
  id: string;
  name: string;
  title: string;
  wide?: boolean;
  locale: Locale;
  caseLabel: string;
  links?: ReactNode;
  visual: ReactNode;
}) {
  const hasCase = (CASE_SLUGS as readonly string[]).includes(id);
  return (
    <article id={id} className={wide ? "show show--wide" : "show"} style={tone(id)} aria-labelledby={`${id}-title`}>
      {hasCase ? (
        // The picture opens the case too; the text link below is the one keyboards stop at.
        <a className="show__stage" href={`/${locale}/work/${id}`} tabIndex={-1} data-track={`case-${id}`}>
          {visual}
        </a>
      ) : (
        <div className="show__stage">{visual}</div>
      )}
      <div className="show__cap">
        <h3 id={`${id}-title`}>
          <strong>{name}</strong> <span>{title}</span>
        </h3>
        <div className="show__links">
          {links}
          <CaseLink slug={id} locale={locale} label={caseLabel} />
        </div>
      </div>
    </article>
  );
}

export function Work({ ctx }: { ctx: PageContext }) {
  const { t, locale, links, products } = ctx;
  const { store, work } = t;
  const figures = store.figures
    .map((figure) => ({ ...figure, value: withProducts(figure.value, products >= 10 ? Math.floor(products / 10) * 10 : 0) }))
    .filter((figure): figure is { value: string; label: string } => figure.value !== null);
  const botName = work.glance.find((item) => item.href === "#store-bot")?.name ?? t.bot.kicker;

  return (
    <section id="work" className="section" aria-labelledby="work-title">
      <div className="shell">
        <header className="section__head">
          <h2 id="work-title" className="section__title">
            {work.title}
          </h2>
        </header>

        <div className="shows">
          <Show
            id="gh-store"
            wide
            name={store.name}
            title={store.title}
            locale={locale}
            caseLabel={t.ui.caseStudy}
            visual={<StoreShots shots={store.shots} locale={locale} />}
            links={
              <>
                <Out className="text-link" href={links.store} newTab={t.ui.newTab} track="store-site">
                  {store.visit}
                  <ExternalIcon size={14} />
                </Out>
                <Out className="text-link" href={links.storeBot} newTab={t.ui.newTab} track="store-bot">
                  {store.openBot}
                  <ExternalIcon size={14} />
                </Out>
                {links.storeChannel ? (
                  <Out className="text-link" href={links.storeChannel} newTab={t.ui.newTab} track="store-channel">
                    {store.channel}
                    <ExternalIcon size={14} />
                  </Out>
                ) : null}
              </>
            }
          />

          {figures.length ? (
            <ul className="figures">
              {figures.map((figure) => (
                <li key={figure.label} className="figure">
                  <strong>
                    <bdi dir="ltr">{figure.value}</bdi>
                  </strong>
                  <p>{figure.label}</p>
                </li>
              ))}
            </ul>
          ) : null}

          <Show
            id="store-bot"
            wide
            name={botName}
            title={t.bot.title}
            locale={locale}
            caseLabel={t.ui.caseStudy}
            visual={<BotMedia bot={t.bot} locale={locale} />}
          />

          {t.projects.map((project) => (
            <Show
              key={project.id}
              id={project.id}
              name={project.name}
              title={project.title}
              locale={locale}
              caseLabel={t.ui.caseStudy}
              visual={<StorefrontShots project={project} locale={locale} />}
              links={project.links.slice(0, 1).map((link) => (
                <Out key={link.href} href={link.href} newTab={t.ui.newTab} className="text-link">
                  {link.label}
                  <ExternalIcon size={14} />
                </Out>
              ))}
            />
          ))}

          <ContactPages cards={t.cards} />
        </div>
      </div>
    </section>
  );
}

/**
 * Contact pages with a QR for business owners, shown by desk cards in the
 * themes of pages I've made, redrawn with my own details (no client names).
 * There is no case study, so this one keeps its explaining line.
 */
function ContactPages({ cards }: { cards: Dictionary["cards"] }) {
  const shots = cards.shots.filter((shot) => shot.id).slice(0, 2);
  if (!cards.title || !shots.length) return null;
  return (
    <article id="contact-pages" className="show show--wide" style={tone("cards")} aria-labelledby="contact-pages-title">
      <div className="show__stage show__stage--cards">
        {shots.map((shot) => (
          <Image key={shot.id} src={`/media/cards/${shot.id}.webp`} alt={shot.alt} width={760} height={1078} sizes="(max-width: 899px) 42vw, 300px" />
        ))}
      </div>
      <div className="show__cap">
        <div>
          <h3 id="contact-pages-title">
            <strong>{cards.title}</strong>
          </h3>
          <p>{cards.lead}</p>
        </div>
        {cards.cta.label ? (
          <div className="show__links">
            <TopicLink topic={cards.cta.topic} className="text-link">
              {cards.cta.label}
            </TopicLink>
          </div>
        ) : null}
      </div>
    </article>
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
        <Image src={src("desktop")} alt={project.shots.desktop} width={2000} height={1250} sizes="(max-width: 900px) 92vw, 640px" />
      </figure>
      <figure className="phone-shot">
        <Image src={src("mobile")} alt={project.shots.mobile} width={780} height={1688} sizes="(max-width: 640px) 30vw, 160px" />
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
