import type { ReactNode } from "react";
import { ArrowIcon, ExternalIcon } from "@/components/icons";
import Image from "next/image";
import { CASE_SLUGS, type Dictionary, type Locale, type Project } from "@/lib/content";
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

export function Work({ ctx }: { ctx: PageContext }) {
  const { t, locale, links, products } = ctx;
  const { store, work } = t;
  const figures = store.figures
    .map((figure) => ({ ...figure, value: withProducts(figure.value, products >= 10 ? Math.floor(products / 10) * 10 : 0) }))
    .filter((figure): figure is { value: string; label: string } => figure.value !== null);

  return (
    <section id="work" className="section" aria-labelledby="work-title">
      <div className="shell">
        <header className="section__head">
          <p className="section__label">{work.label}</p>
          <h2 id="work-title" className="section__title">
            {work.title}
          </h2>
          <p className="section__lead">{work.lead}</p>
        </header>

        {work.glance.length ? (
          <ul className="glance">
            {work.glance.map((item) => (
              <li key={item.href + item.name}>
                <a className="glance__card" href={item.href}>
                  <strong>{item.name}</strong>
                  <span>{item.line}</span>
                </a>
              </li>
            ))}
          </ul>
        ) : null}

        {/* ── GH Store, the flagship ── */}
        <article id="gh-store" className="feature" aria-labelledby="store-title">
          <div className="feature__intro">
            <div className="feature__text">
              <p className="kicker">
                <strong>{store.name}</strong>
                <span className="status-dot status-dot--open" aria-hidden="true" />
                {store.kicker}
              </p>
              <h3 id="store-title" className="feature__title">
                {store.title}
              </h3>
              <p className="feature__body">{store.body}</p>
              <div className="feature__actions">
                <Out className="btn btn--sm press" href={links.store} newTab={t.ui.newTab} track="store-site">
                  {store.visit}
                  <ExternalIcon />
                </Out>
                <Out className="btn btn--sm btn--ghost press" href={links.storeBot} newTab={t.ui.newTab} track="store-bot">
                  {store.openBot}
                </Out>
                {links.storeChannel ? (
                  <Out className="btn btn--sm btn--ghost press" href={links.storeChannel} newTab={t.ui.newTab} track="store-channel">
                    {store.channel}
                  </Out>
                ) : null}
              </div>
              <CaseLink slug="gh-store" locale={locale} label={t.ui.caseStudy} />
            </div>

            <div className="feature__side">
              <ul className="doors">
                {store.doors.map((door) => (
                  <li key={door.name} className="door">
                    <strong>{door.name}</strong>
                    <span>
                      <bdi>{door.detail}</bdi>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <StoreShots shots={store.shots} locale={locale} />
        </article>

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

        {store.principles.length ? (
          <div className="promises">
            <h3 className="principles__title">
              {store.principlesTitle}
            </h3>
            <ul className="principles">
              {store.principles.map((principle) => (
                <li key={principle.title} className="principle">
                  <h4>{principle.title}</h4>
                  <p>{principle.body}</p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {/* ── the client work ── */}
        <BotShowcase bot={t.bot} locale={locale} caseLabel={t.ui.caseStudy} />

        <div className="projects">
          {t.projects.map((project) => (
            <ProjectCard key={project.id} project={project} locale={locale} newTab={t.ui.newTab} caseLabel={t.ui.caseStudy} />
          ))}
        </div>

        <ContactPages cards={t.cards} />
      </div>
    </section>
  );
}

/**
 * Contact pages with a QR for business owners: one block, shown by desk cards in
 * the themes of pages I've made, redrawn with my own details (no client names).
 */
function ContactPages({ cards }: { cards: Dictionary["cards"] }) {
  const shots = cards.shots.filter((shot) => shot.id).slice(0, 2);
  if (!cards.title || !shots.length) return null;
  return (
    <section id="contact-pages" className="pages" aria-labelledby="contact-pages-title">
      <div className="pages__cards">
        {shots.map((shot) => (
          <figure key={shot.id} className="pages__card">
            <Image src={`/media/cards/${shot.id}.webp`} alt={shot.alt} width={760} height={1078} sizes="(max-width: 899px) 45vw, 256px" />
          </figure>
        ))}
      </div>
      <div className="pages__body">
        <h3 id="contact-pages-title">{cards.title}</h3>
        <p className="pages__lead">{cards.lead}</p>
        {cards.points.length ? (
          <ul className="pages__points">
            {cards.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        ) : null}
        {cards.cta.label ? (
          <TopicLink topic={cards.cta.topic} className="btn btn--sm btn--ghost press pages__cta">
            {cards.cta.label}
          </TopicLink>
        ) : null}
      </div>
    </section>
  );
}

function ProjectCard({ project, locale, newTab, caseLabel }: { project: Project; locale: Locale; newTab: string; caseLabel: string }) {
  return (
    <article id={project.id} className="project" aria-labelledby={`${project.id}-title`}>
      <div className="project__visual">
        <StorefrontShots project={project} locale={locale} />
      </div>
      <div className="project__body">
        <p className="kicker">
          <strong>{project.name}</strong>
          {project.live ? <span className="status-dot status-dot--open" aria-hidden="true" /> : null}
          {project.kicker}
        </p>
        <h3 id={`${project.id}-title`} className="project__title">
          {project.title}
        </h3>
        {/* The details live on the case study; the home page keeps it to a line. */}
        <p className="project__text">{project.body}</p>
        <div className="project__foot">
          <div className="project__links">
            {project.cta.label ? (
              <TopicLink topic={project.cta.topic} className="btn btn--sm btn--ghost press">
                {project.cta.label}
              </TopicLink>
            ) : null}
            {project.links.map((link) => (
              <Out key={link.href} href={link.href} newTab={newTab} className="text-link">
                {link.label}
                <ExternalIcon size={14} />
              </Out>
            ))}
          </div>
          <CaseLink slug={project.id} locale={locale} label={caseLabel} />
        </div>
      </div>
    </article>
  );
}

/** Real screens of a live store, shown without its name or logo (public/media/<id>). */
export function StorefrontShots({ project, locale }: { project: Project; locale: Locale }) {
  const src = (kind: string) => `/media/${project.id}/${kind}-${locale}.webp`;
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
          src={`/media/${project.id}/more-${locale}.webp`}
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
        const src = `/media/${project.id}/gallery-${index + 1}.webp`;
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
export function BotShowcase({ bot, locale, caseLabel, compact = false }: { bot: Dictionary["bot"]; locale: Locale; caseLabel: string; compact?: boolean }) {
  return (
    <article id={compact ? undefined : "store-bot"} className="botcase" aria-labelledby="bot-title">
      <div className="botcase__text">
        <p className="kicker">{bot.kicker}</p>
        <h3 id="bot-title" className="project__title botcase__title">
          {bot.title}
        </h3>
        <p className="project__text">{bot.body}</p>
        <p className="botcase__note">{bot.note}</p>
        {!compact ? (
          <div className="botcase__actions">
            {bot.cta.label ? <TopicLink topic={bot.cta.topic} className="btn btn--sm btn--ghost press">{bot.cta.label}</TopicLink> : null}
            <CaseLink slug="store-bot" locale={locale} label={caseLabel} />
          </div>
        ) : null}
      </div>

      <BotMedia bot={bot} locale={locale} />
    </article>
  );
}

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
