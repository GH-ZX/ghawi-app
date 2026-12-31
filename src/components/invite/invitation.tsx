"use client";

import { Fragment, useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import {
  addressee,
  describeDate,
  fatherParts,
  fillTemplate,
  mapEmbedUrl,
  NAME_TOKENS,
  shownParties,
  splitTemplate,
  startInstant,
  tokenValue,
  type InviteConfig,
  type InviteGuest,
  type InvitePhoto,
  type TokenKey,
} from "@/lib/invite";
import { INVITE_ROOT, inviteAddress, MAIN_INVITE } from "@/lib/invite-domains";
import { inkOf } from "@/lib/invite-looks";
import { ownColors, type MiddleKey } from "@/lib/invite-style";
import type { TextKey } from "@/lib/invite-texts";
import { ContractMark, CoupleSilhouette } from "./art";
import { Backdrop, lookProps } from "./backdrop";
import { DayStrip, MonthGrid } from "./calendar";
import { Contact } from "./contact";
import { Countdown } from "./countdown";
import { Couple, Divider } from "./couple";
import { Envelope } from "./envelope";
import { FilmOpening } from "./film-opening";
import { Frame } from "./frame";
import { Gallery } from "./gallery";
import { RuleIconSvg } from "./icons";
import { Blessing, VerseCartouche } from "./islamic";
import { ModeToggle } from "./mode-toggle";
import { Song } from "./song";
import { Monogram } from "./monogram";
import { type GuestReply, RsvpForm } from "./rsvp-form";
import { Splash } from "./splash";
import { StyleProvider } from "./style-context";

export type InvitationProps = {
  /** The invitation's id: which one the reply, the photos and the calendar belong to. */
  invite: string;
  /** Its look (theme, font, ornament) already settled for this link. */
  config: InviteConfig;
  guest: InviteGuest | null;
  /** The guest's earlier reply as JSON (GuestReply), or "". */
  reply: string;
  rsvpClosed: boolean;
  logoUrl: string | null;
  songUrl: string | null;
  slug: string;
  /** Photos placed on the invitation, already filtered to what this link may see. */
  photos: InvitePhoto[];
  /** The editor's live preview: straight to the page, no welcome screen or envelope. */
  instant?: boolean;
};

/** Clicks on these do their own thing; anywhere else, a tap moves to the next section. */
const INTERACTIVE = "a, button, input, textarea, select, label, form, .viewer";

const noChange = () => () => {};

/** Stagger index for a reveal. */
const at = (i: number) => ({ "--i": i }) as CSSProperties;

export function Invitation({ invite, config, guest, reply, rsvpClosed, logoUrl, songUrl, slug, photos, instant = false }: InvitationProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  // Welcome screen → envelope → the invitation.
  const [splashDone, setSplashDone] = useState(instant);
  const [opened, setOpened] = useState(instant);
  const onSplashDone = useCallback(() => setSplashDone(true), []);
  const onOpened = useCallback(() => setOpened(true), []);
  // The page is drawn before the reply is known (lib/invite-template.ts), so it joins once the page is live.
  const live = useSyncExternalStore(noChange, () => true, () => false);
  const existing = live && reply ? (JSON.parse(reply) as GuestReply) : null;
  const to = addressee(guest);
  const parties = shownParties(config, guest?.parties);
  /** One of the page's phrases, its tokens filled in; "" when the owner blanked it. */
  const fill = (line: string) => fillTemplate(line, config, { name: to, site: inviteAddress(invite) });
  const t = (key: TextKey) => fill(config.texts[key]);
  const logo = { logoUrl, tint: config.logoTint };
  const { looks, entrance } = config;
  const page = looks.page;
  const { own, vars } = ownColors(config.style);

  // Once the envelope is gone, each element fades up as it scrolls in — once.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !opened) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-in");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    // The live preview skips this: its sections come and go as they are edited, and all stay in view.
    if (!instant) root.querySelectorAll("[data-reveal]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [opened, instant]);

  // Count the visit (not the admin's previews, not link-preview bots: they run no script).
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("preview")) return;
    const key = `iv-seen-${slug}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* private mode: count anyway */
    }
    const body = JSON.stringify({ slug });
    if (!navigator.sendBeacon?.("/api/invite/open", new Blob([body], { type: "application/json" }))) {
      void fetch("/api/invite/open", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true });
    }
  }, [slug]);

  const date = describeDate(config.startsAt);
  const start = startInstant(config.startsAt, config.utcOffset);
  const both = parties.length > 1;

  /** A name inside a sentence, in the names' own face; a father with his title and "رحمه الله" around it. */
  const nameOf = (key: TokenKey) => {
    if (key !== "groomFather" && key !== "brideFather") {
      const value = tokenValue(key, config);
      return value ? <span className="iv-name">{value}</span> : null;
    }
    const f = fatherParts(config, key === "groomFather" ? "groom" : "bride");
    return (
      <span className="iv-father">
        {f.title ? `${f.title} ` : ""}
        <span className="iv-name iv-name--father">{f.name}</span>
        {f.after ? <span className="iv-father__after"> {f.after}</span> : null}
      </span>
    );
  };
  /** A tap anywhere that isn't a control brings the next section to the top. */
  function advance(event: MouseEvent<HTMLElement>) {
    if ((event.target as Element).closest(INTERACTIVE)) return;
    if (window.getSelection()?.toString()) return;
    const sections = Array.from(event.currentTarget.children) as HTMLElement[];
    const next = sections.find((el) => el.getBoundingClientRect().top > 12);
    if (!next) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    next.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  /** A sentence with its names styled. */
  const line = (template: string) =>
    splitTemplate(template).map((part, i) => (
      <Fragment key={i}>
        {typeof part === "string" ? part : !("key" in part) ? null : NAME_TOKENS.includes(part.key) ? nameOf(part.key) : fill(`{${part.key}}`)}
      </Fragment>
    ));

  /** What stands between the first card and the farewell, in the order the owner gave it. */
  const middle: Record<MiddleKey, ReactNode> = {
    // The words.
    words: (
      <section {...lookProps(config, "words", "iv-words")}>
        <Backdrop look={looks.words} />
        {config.verseEnabled && config.verseText ? <VerseCartouche text={config.verseText} cite={config.verseRef} frame={config.style.verse} /> : null}
        <p className="iv-opening" data-reveal>
          {line(config.opening)}
        </p>
        <Divider className="iv-ornament" reveal />
        <p className="iv-line" data-reveal>
          {line(config.invitationLine)}
        </p>
        {config.contractEnabled ? <ContractMark caption={fill(config.contractCaption)} /> : null}
        {to ? (
          <div className="iv-for" data-reveal>
            {t("forLine") ? <span>{t("forLine")}</span> : null}
            <strong>{to}</strong>
          </div>
        ) : null}
        <p className="iv-personal" data-reveal>
          {line(guest?.note || config.personalLine)}
        </p>
      </section>
    ),
    // When.
    when: date ? (
      <section {...lookProps(config, "when", "iv-when")}>
        <Backdrop look={looks.when} />
        <Kicker>{t("whenTitle")}</Kicker>
        <div data-reveal>
          {config.monthEnabled ? <MonthGrid startsAt={config.startsAt} /> : <DayStrip startsAt={config.startsAt} />}
        </div>
        <p className="iv-dayline" data-reveal>
          {date.weekday} {date.day} {date.month} {date.year}
        </p>
        <p className="iv-time" data-reveal>
          {t("timePrefix")} {date.time}
        </p>
        {config.hijriEnabled && date.hijri ? (
          <p className="iv-hijri" data-reveal>
            {date.hijri}
          </p>
        ) : null}
        {config.countdownEnabled && start ? (
          <div className="iv-count" data-reveal>
            <Countdown target={start.getTime()} now={t("countNow")} after={t("countAfter")} />
          </div>
        ) : null}
      </section>
    ) : null,
    // Where.
    venues: parties.length ? (
    <section {...lookProps(config, "venues", "iv-venues")}>
      <Backdrop look={looks.venues} />
      <Kicker>{t(both ? "venuesTitleTwo" : "venuesTitleOne")}</Kicker>
      {both && t("venuesNote") ? (
        <p className="iv-venues__note" data-reveal>
          {t("venuesNote")}
        </p>
      ) : null}
      <div className="iv-venues__list" data-count={parties.length}>
        {parties.map((key, i) => {
          const event = config.events[key];
          return (
            <article key={key} className="iv-venue" data-reveal style={at(i)}>
              {event.title ? <h2 className="iv-venue__title">{event.title}</h2> : null}
              {event.venue ? <p className="iv-venue__name">{event.venue}</p> : null}
              {event.address ? <p className="iv-venue__address">{event.address}</p> : null}
              {event.note ? <p className="iv-venue__note">{event.note}</p> : null}
              {event.mapCoords ? (
                <div className="iv-map">
                  <iframe
                    title={`خريطة ${event.venue || event.title}`}
                    src={mapEmbedUrl(event.mapCoords)}
                    loading="lazy"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                  />
                </div>
              ) : null}
              <div className="iv-venue__links">
                {event.mapUrl ? (
                  <a className="iv-pill iv-pill--solid" href={event.mapUrl} target="_blank" rel="noopener noreferrer">
                    <PinIcon /> {t("mapButton")}
                  </a>
                ) : t("mapSoon") ? (
                  <span className="iv-pill iv-pill--quiet">{t("mapSoon")}</span>
                ) : null}
                {start ? (
                  <a className="iv-pill" href={`/api/invite/ics?invite=${invite}&party=${key}`} download>
                    <CalendarIcon /> {t("calendarButton")}
                  </a>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    </section>
    ) : null,
    // Photos — the section only exists once the admin has added some.
    photos: photos.length ? <Gallery title={fill(config.inviteGalleryTitle)} photos={photos} slug={slug} look={{ ...lookProps(config, "photos", "gallery"), children: <Backdrop look={looks.photos} /> }} /> : null,
    // Gentle requests.
    notes: config.rules.length ? (
      <section {...lookProps(config, "notes", "iv-notes")}>
        <Backdrop look={looks.notes} />
        <Kicker>{fill(config.notesTitle)}</Kicker>
        {config.rules.map((rule, i) => (
          <div key={i} className="iv-note" data-reveal style={at(i)}>
            <span className="iv-note__icon" aria-hidden="true">
              <RuleIconSvg icon={rule.icon} />
            </span>
            {rule.title ? <h3>{fill(rule.title)}</h3> : null}
            {rule.text ? <p>{fill(rule.text)}</p> : null}
          </div>
        ))}
      </section>
    ) : null,
    // RSVP.
    rsvp: config.rsvpEnabled ? (
      <section {...lookProps(config, "rsvp", "iv-rsvp")} id="rsvp">
        <Backdrop look={looks.rsvp} />
        {config.coupleArtEnabled ? <CoupleSilhouette /> : null}
        <div className="reply" data-reveal>
          {t("rsvpTitle") ? <p className="iv-kicker">{t("rsvpTitle")}</p> : null}
          {t("rsvpQuestion") ? <h2 className="reply__title">{t("rsvpQuestion")}</h2> : null}
          <RsvpForm key={existing ? "replied" : "new"} invite={invite} slug={slug} guestName={guest ? to : null} existing={existing} closed={rsvpClosed} text={t} />
        </div>
      </section>
    ) : null,
    // Contact.
    contact: config.contactEnabled ? <Contact title={fill(config.contactTitle)} text={fill(config.contactText)} contacts={config.contacts} look={{ ...lookProps(config, "contact", "iv-contact"), children: <Backdrop look={looks.contact} /> }} /> : null,
  };

  return (
    <StyleProvider style={config.style}>
      <div ref={rootRef} className={page.bg || page.mode ? "iv look" : "iv"} data-theme={config.theme} data-mode={page.mode || undefined} data-font={config.font} data-name-font={config.nameFont || undefined} data-metal={config.metal} data-own={own} data-ink={inkOf(page.bg)} style={vars} data-opened={opened || undefined} data-instant={instant || undefined}>
        <Backdrop look={page} page />
        {/* An invitation made only light or only dark leaves nothing to switch. */}
        {page.mode ? null : <ModeToggle />}
        {songUrl && !instant ? <Song src={songUrl} /> : null}

        {instant ? null : entrance.kind === "film" ? (
          opened ? null : (
            <FilmOpening
              bg={entrance.bg}
              title={fill(to ? config.splashTitle : config.generalTitle)}
              to={to}
              line={fill(config.generalLine)}
              button={t("filmButton")}
              groom={config.groomShort}
              bride={config.brideDisplay}
              dateLine={tokenValue("date", config)}
              logo={logo}
              silent={Boolean(songUrl)}
              theme={config.theme}
              metal={config.metal}
              onOpened={onOpened}
            />
          )
        ) : splashDone ? (
          <Envelope
            to={to}
            label={to ? t("envelopeLabel") : fill(config.generalTitle)}
            generalLine={fill(config.generalLine)}
            hint={t("envelopeHint")}
            groom={config.groomShort}
            bride={config.brideDisplay}
            dateLine={tokenValue("date", config)}
            logo={logo}
            onOpened={onOpened}
          />
        ) : (
          <Splash
            title={fill(to ? config.splashTitle : config.generalTitle)}
            to={to}
            line={to ? t("splashGuestLine") : fill(config.generalLine)}
            text={fill(config.splashText)}
            skip={t("splashSkip")}
            groom={config.groomShort}
            bride={config.brideDisplay}
            logo={logo}
            onDone={onSplashDone}
          />
        )}

        <main className="iv-main" onClick={instant ? undefined : advance}>
          {/* The couple, in a square frame */}
          <section {...lookProps(config, "hero", "iv-hero")}>
            <Backdrop look={looks.hero} />
            <Frame kind={config.style.frame}>
              <Monogram {...logo} className="frame__mono" />
              {t("kicker") ? <p className="frame__kicker">{t("kicker")}</p> : null}
              <Couple as="h1" groom={config.groomShort} bride={config.brideDisplay} className="couple--hero" />
              {date ? (
                <p className="frame__date">
                  {date.weekday} {date.day} {date.month} {date.year}
                  <span>
                    {t("timePrefix")} {date.time}
                  </span>
                </p>
              ) : null}
            </Frame>
            {t("heroTap") ? <p className="iv-tap">{t("heroTap")}</p> : null}
            <span className="iv-cue" aria-hidden="true" />
          </section>

          {config.style.order.map((key) => (
            <Fragment key={key}>{middle[key]}</Fragment>
          ))}

          {/* Farewell */}
          <footer {...lookProps(config, "end", "iv-end")}>
            <Backdrop look={looks.end} />
            {config.blessingEnabled && config.blessingText ? <Blessing text={fill(config.blessingText)} emblem={config.style.emblem} /> : null}
            <p className="iv-end__closing" data-reveal>
              {line(config.closing)}
            </p>
            <div data-reveal>
              <Couple groom={config.groomShort} bride={config.brideDisplay} className="couple--end" />
            </div>
            {config.families ? (
              <p className="iv-end__families" data-reveal>
                {config.families}
              </p>
            ) : null}
            <div className="iv-end__mark" data-reveal>
              <Monogram {...logo} className="iv-end__mono" />
            </div>
            {t("footer") ? <p className="iv-end__site">{t("footer")}</p> : null}
            {invite === MAIN_INVITE && t("credit") ? (
              <a className="iv-credit" href={`https://${INVITE_ROOT}`} target="_blank" rel="noopener">
                {t("credit")}
              </a>
            ) : null}
          </footer>
        </main>
      </div>
    </StyleProvider>
  );
}

/** A section's small title; a blank one takes no room. */
function Kicker({ children }: { children: string }) {
  if (!children) return null;
  return (
    <p className="iv-kicker" data-reveal>
      {children}
    </p>
  );
}

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
      <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="9.5" r="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="15" rx="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}
