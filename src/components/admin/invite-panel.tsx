"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  addressee,
  arabicDigits,
  fillTemplate,
  INVITE_THEMES,
  openParties,
  THEME_LABELS,
  type InviteConfig,
  type InviteTheme,
  type Parties,
} from "@/lib/invite";
import { InviteContext, useInvite } from "./invite-context";
import { PhotosPanel } from "./invite-photos";
import { PARTY_FALLBACK, SettingsView } from "./invite-settings";
import { QrDialog } from "./qr-card";

/*
 * The editor of one invitation: its guests and their personal links, its
 * photos, and everything the page says and looks like. The site's admin opens
 * it from the list of all; its owner lands on it at invite.ghawi.app/dashboard.
 * Arabic, right to left.
 */

type GuestRow = {
  id: number;
  slug: string;
  name: string;
  honorific: string;
  parties: Parties;
  seats: number;
  theme: InviteTheme | null;
  note: string;
  created_at: string;
  first_open: string | null;
  last_open: string | null;
  open_count: number;
  rsvp_id: number | null;
  attending: number | null;
  men: number | null;
  women: number | null;
  message: string | null;
  replied_at: string | null;
};

type GeneralRow = { id: number; name: string; attending: number; men: number; women: number; message: string; created_at: string };

/** `suffix` is set for a new guest only: the random tail of their link. */
type Draft = { id?: number; suffix?: string; slug: string; name: string; honorific: string; parties: Parties; seats: number; theme: InviteTheme | ""; note: string };

const EMPTY_DRAFT: Draft = { slug: "", name: "", honorific: "", parties: "both", seats: 2, theme: "", note: "" };

const HONORIFICS = ["السيد", "السيدة", "الآنسة", "الأستاذ", "الأستاذة", "الحاج", "الحاجة", "الدكتور", "الدكتورة", "عائلة", "آل"];

/** What the invitation calls each of its places; "both" for the two together. */
function partyLabel(config: InviteConfig, parties: Parties): string {
  return parties === "both" ? "المكانان" : config.events[parties].title || PARTY_FALLBACK[parties];
}

const ERRORS: Record<string, string> = {
  bad_slug: "الرابط: أحرف لاتينية صغيرة وأرقام وشرطة فقط، مثل haifa أو abu-omar.",
  slug_taken: "هذا الرابط مستخدم لمدعو آخر.",
  need_name: "اكتب اسم المدعو.",
  bad_seats: "عدد المقاعد بين ١ و٣٠.",
};

const when = new Intl.DateTimeFormat("ar-SY", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const formatWhen = (iso: string | null) => (iso ? when.format(new Date(iso)) : "");

/** A Latin link from an Arabic name: a starting point the admin can edit. */
const LATIN: Record<string, string> = {
  ا: "a", أ: "a", إ: "i", آ: "a", ب: "b", ت: "t", ث: "th", ج: "j", ح: "h", خ: "kh", د: "d", ذ: "th", ر: "r",
  ز: "z", س: "s", ش: "sh", ص: "s", ض: "d", ط: "t", ظ: "z", ع: "a", غ: "gh", ف: "f", ق: "q", ك: "k", ل: "l",
  م: "m", ن: "n", ه: "h", ة: "a", و: "o", ي: "i", ى: "a", ء: "", ؤ: "o", ئ: "e", " ": "-",
};
function suggestSlug(name: string): string {
  const latin = Array.from(name.trim().toLowerCase())
    .map((ch) => (/[a-z0-9-]/.test(ch) ? ch : (LATIN[ch] ?? "")))
    .join("");
  return latin.replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, SLUG_BASE_MAX);
}

/*
 * A new guest's link is the readable part plus a random tail —
 * <address>/haifa-k7m2qx9wbe — so nobody can reach a guest's invitation
 * (or the photos meant for their party) by guessing a name. Ten characters
 * from 32 unambiguous ones (no 0/o, 1/l): 50 bits, about 10^15 links per
 * name — far beyond online guessing — and 256 divides evenly by 32, so
 * every character is equally likely.
 */
const SUFFIX_ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
const SUFFIX_LENGTH = 10;
const SLUG_BASE_MAX = 40 - SUFFIX_LENGTH - 1;

function randomSuffix(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(SUFFIX_LENGTH));
  return Array.from(bytes, (b) => SUFFIX_ALPHABET[b % SUFFIX_ALPHABET.length]).join("");
}

type Images = { logo: string | null; share: string | null };

export function InvitePanel({ invite: id, label, onBack, ownerName }: { invite: string; label?: string; onBack?: () => void; ownerName?: string }) {
  return (
    <InviteContext value={id}>
      <Panel label={label} onBack={onBack} ownerName={ownerName} />
    </InviteContext>
  );
}

function Panel({ label, onBack, ownerName }: { label?: string; onBack?: () => void; ownerName?: string }) {
  const router = useRouter();
  const invite = useInvite();
  const [configUrl, guestsUrl] = [invite.api("config"), invite.api("guests")];
  const [view, setView] = useState<"guests" | "photos" | "settings">("settings");
  const [config, setConfig] = useState<InviteConfig | null>(null);
  const [images, setImages] = useState<Images>({ logo: null, share: null });
  const [guests, setGuests] = useState<GuestRow[] | null>(null);
  const [general, setGeneral] = useState<GeneralRow[]>([]);
  const [loadError, setLoadError] = useState("");
  const [version, setVersion] = useState(0);
  const reload = () => setVersion((v) => v + 1);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const [c, g] = await Promise.all([
          fetch(configUrl, { signal: controller.signal, cache: "no-store" }),
          fetch(guestsUrl, { signal: controller.signal, cache: "no-store" }),
        ]);
        if (c.status === 401 || g.status === 401) return router.refresh();
        if (!c.ok || !g.ok) throw new Error("load");
        const cb = (await c.json()) as { config: InviteConfig } & Images;
        const gb = (await g.json()) as { guests: GuestRow[]; general: GeneralRow[] };
        setConfig((current) => current ?? cb.config);
        setImages({ logo: cb.logo, share: cb.share });
        setGuests(gb.guests);
        setGeneral(gb.general);
        setLoadError("");
      } catch {
        if (!controller.signal.aborted) setLoadError("تعذّر تحميل بيانات الدعوة. حدّثوا الصفحة، وإن تكرّر الأمر فجرّبوا بعد قليل.");
      }
    })();
    return () => controller.abort();
  }, [router, version, configUrl, guestsUrl]);

  return (
    <section className="ivp" dir="rtl" lang="ar">
      <div className="ivp__head">
        <div>
          <h2>{ownerName ? `أهلاً ${ownerName}` : label ?? (config ? `${config.groomShort} ♥ ${config.brideDisplay}` : "الدعوة")}</h2>
          <p className="muted">
            <a href={invite.url()} target="_blank" rel="noopener noreferrer" dir="ltr">
              {invite.address}
            </a>{" "}
            · ما تحفظونه يظهر في الدعوة فوراً
          </p>
        </div>
        <div className="ivp__head-actions">
          <div className="seg" role="group" aria-label="القسم">
            <button type="button" className="press" aria-pressed={view === "settings"} onClick={() => setView("settings")}>
              الدعوة
            </button>
            <button type="button" className="press" aria-pressed={view === "guests"} onClick={() => setView("guests")}>
              المدعوون
            </button>
            <button type="button" className="press" aria-pressed={view === "photos"} onClick={() => setView("photos")}>
              الصور
            </button>
          </div>
          {onBack ? (
            <button type="button" className="btn btn--xs btn--ghost press" onClick={onBack}>
              كل الدعوات
            </button>
          ) : null}
        </div>
      </div>

      {loadError ? (
        <p className="login__alert" role="alert">
          {loadError}
        </p>
      ) : null}

      {ownerName && config ? <OwnerStrip config={config} logo={images.logo} /> : null}

      {!config || !guests ? (
        loadError ? null : (
          <div className="empty">
            <span className="spinner" aria-hidden="true" />
            جارٍ التحميل…
          </div>
        )
      ) : (
        <>
          {/* Kept while the others are open, so unsaved edits survive a look at the guests. */}
          <div hidden={view !== "settings"}>
            <SettingsView config={config} setConfig={setConfig} images={images} setImages={(change) => setImages((now) => ({ ...now, ...change }))} />
          </div>
          {view === "guests" ? <GuestsView config={config} logo={images.logo} guests={guests} general={general} reload={reload} /> : null}
          {view === "photos" ? <PhotosPanel config={config} /> : null}
        </>
      )}
    </section>
  );
}

/** "باقي ١٣ يوماً": how far the day is, in the form each number takes. */
function daysLeft(startsAt: string): string {
  const day = new Date(`${startsAt.slice(0, 10)}T00:00:00Z`).getTime();
  if (Number.isNaN(day)) return "";
  const now = new Date();
  const left = Math.round((day - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000);
  if (left < 0) return "";
  if (left === 0) return "اليوم";
  if (left === 1) return "غداً";
  if (left === 2) return "باقي يومان";
  return `باقي ${arabicDigits(left)} ${left <= 10 ? "أيام" : "يوماً"}`;
}

/** What an owner comes for most: how long is left, and their link to send. */
function OwnerStrip({ config, logo }: { config: InviteConfig; logo: string | null }) {
  const left = daysLeft(config.startsAt);
  return (
    <div className="card card--pad ivp__general">
      <div className="ivp__strip">
        <strong>
          {config.groomShort} ♥ {config.brideDisplay}
        </strong>
        <span className="message__tags">
          <span className="badge badge--soft">{config.occasion}</span>
          {left ? <span className="badge badge--good">{left}</span> : null}
        </span>
      </div>
      <LinkTools slug="" to="" config={config} logo={logo} theme={config.theme} />
    </div>
  );
}

/* ------------------------------------------------------------------ *
 *  Guests
 * ------------------------------------------------------------------ */

function GuestsView({ config, logo, guests, general, reload }: { config: InviteConfig; logo: string | null; guests: GuestRow[]; general: GeneralRow[]; reload: () => void }) {
  const invite = useInvite();
  const parties = openParties(config);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [query, setQuery] = useState("");

  const stats = useMemo(() => {
    const replies = [
      ...guests.filter((g) => g.rsvp_id).map((g) => ({ attending: g.attending === 1, men: g.men ?? 0, women: g.women ?? 0 })),
      ...general.map((r) => ({ attending: r.attending === 1, men: r.men, women: r.women })),
    ];
    return {
      invites: guests.length,
      opened: guests.filter((g) => g.open_count > 0).length,
      men: replies.filter((r) => r.attending && r.men > 0).length,
      women: replies.filter((r) => r.attending && r.women > 0).length,
      declined: replies.filter((r) => !r.attending).length,
      waiting: guests.filter((g) => !g.rsvp_id).length,
    };
  }, [guests, general]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return guests;
    return guests.filter((g) => [g.name, g.honorific, g.slug, g.note].some((f) => f.toLowerCase().includes(needle)));
  }, [guests, query]);

  async function remove(guest: GuestRow) {
    if (!window.confirm(`حذف دعوة ${addressee(guest)} وردّها نهائياً؟`)) return;
    await fetch(invite.api("guests", { id: guest.id }), { method: "DELETE" });
    reload();
  }

  async function removeReply(id: number, who: string) {
    if (!window.confirm(`حذف ردّ ${who}؟`)) return;
    await fetch(invite.api("rsvps", { id }), { method: "DELETE" });
    reload();
  }

  return (
    <>
      <dl className="kpis ivp__kpis">
        <div className="kpi">
          <dt>الدعوات</dt>
          <dd className="num">{arabicDigits(stats.invites)}</dd>
        </div>
        <div className="kpi">
          <dt>فُتحت</dt>
          <dd className="num">{arabicDigits(stats.opened)}</dd>
        </div>
        {parties.map((party) => (
          <div key={party} className="kpi">
            <dt>{parties.length > 1 ? `سيحضرون · ${partyLabel(config, party)}` : "سيحضرون"}</dt>
            <dd className="num">{arabicDigits(stats[party])}</dd>
          </div>
        ))}
        <div className="kpi">
          <dt>اعتذروا</dt>
          <dd className="num">{arabicDigits(stats.declined)}</dd>
        </div>
        <div className="kpi">
          <dt>لم يردّوا بعد</dt>
          <dd className="num">{arabicDigits(stats.waiting)}</dd>
        </div>
      </dl>

      <div className="card card--pad ivp__general">
        <div className="ivp__general-text">
          <strong>الرابط العام</strong>
          <span className="muted small">بدون اسم، ولكل من يصله. يكتب الزائر اسمه عند تأكيد الحضور.</span>
        </div>
        <LinkTools slug="" to="" config={config} logo={logo} theme={config.theme} />
      </div>

      {draft ? (
        <GuestEditor draft={draft} config={config} onClose={() => setDraft(null)} onSaved={() => (setDraft(null), reload())} />
      ) : (
        <div className="toolbar">
          <button type="button" className="btn btn--sm press" onClick={() => setDraft({ ...EMPTY_DRAFT, suffix: randomSuffix() })}>
            + دعوة جديدة باسم شخص
          </button>
          <label className="search">
            <span className="sr-only">بحث</span>
            <input type="search" placeholder="ابحث بالاسم أو الرابط" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>
      )}

      {shown.length === 0 ? (
        <div className="empty">{query ? "لا نتائج لهذا البحث." : `لا دعوات بعد. أضف أول مدعو، مثلاً هيفاء، فيصبح رابطها مثل ${invite.address}/haifa-k7m2qx9wbe`}</div>
      ) : (
        <ul className="messages">
          {shown.map((g) => {
            const to = addressee(g);
            return (
              <li key={g.id} className="message ivp__guest">
                <div className="message__top">
                  <span className="message__who">
                    <strong>{to}</strong>
                  </span>
                  <span className="message__when">{g.open_count > 0 ? `فتحها ${arabicDigits(g.open_count)} مرة · ${formatWhen(g.last_open)}` : "لم تُفتح بعد"}</span>
                </div>
                <div className="message__tags">
                  {parties.length > 1 ? <span className="badge badge--soft">{partyLabel(config, g.parties)}</span> : null}
                  {g.theme ? <span className="badge badge--soft">ثيم: {THEME_LABELS[g.theme]}</span> : null}
                  {g.rsvp_id ? (
                    g.attending ? (
                      <span className="badge badge--good">
                        سيحضر
                      </span>
                    ) : (
                      <span className="badge badge--warn">اعتذر</span>
                    )
                  ) : (
                    <span className="badge">لم يردّ</span>
                  )}
                </div>
                {g.message ? <p className="message__text">«{g.message}»</p> : null}
                <LinkTools slug={g.slug} to={to} config={config} logo={logo} theme={g.theme ?? config.theme} />
                <div className="message__actions">
                  <button
                    type="button"
                    className="btn btn--xs btn--soft press"
                    onClick={() =>
                      setDraft({ id: g.id, slug: g.slug, name: g.name, honorific: g.honorific, parties: g.parties, seats: g.seats, theme: g.theme ?? "", note: g.note })
                    }
                  >
                    تعديل
                  </button>
                  {g.rsvp_id ? (
                    <button type="button" className="btn btn--xs btn--soft press" onClick={() => removeReply(g.rsvp_id!, to)}>
                      مسح الرد
                    </button>
                  ) : null}
                  <button type="button" className="btn btn--xs btn--danger-soft press" onClick={() => remove(g)}>
                    حذف
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <h3 className="ivp__subhead">ردود الرابط العام · {arabicDigits(general.length)}</h3>
      {general.length === 0 ? (
        <div className="empty">لا ردود من الرابط العام بعد.</div>
      ) : (
        <ul className="messages">
          {general.map((r) => (
            <li key={r.id} className="message">
              <div className="message__top">
                <span className="message__who">
                  <strong>{r.name}</strong>
                </span>
                <span className="message__when">{formatWhen(r.created_at)}</span>
              </div>
              <div className="message__tags">
                {r.attending ? (
                  <span className="badge badge--good">
                    سيحضر
                  </span>
                ) : (
                  <span className="badge badge--warn">اعتذر</span>
                )}
              </div>
              {r.message ? <p className="message__text">«{r.message}»</p> : null}
              <div className="message__actions">
                <button type="button" className="btn btn--xs btn--danger-soft press" onClick={() => removeReply(r.id, r.name)}>
                  حذف
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** The link, plus copy, WhatsApp and preview. An empty slug is the general link. */
function LinkTools({ slug, to, config, logo, theme }: { slug: string; to: string; config: InviteConfig; logo: string | null; theme: InviteTheme }) {
  const invite = useInvite();
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState(false);
  const link = invite.url(slug);
  const message = fillTemplate(config.shareMessage, config, { name: to || "أهلنا وأحبتنا", link, site: invite.address });

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      window.prompt("انسخ الرابط", link);
    }
  }

  return (
    <div className="copy-box ivp__link">
      <a href={link} target="_blank" rel="noopener noreferrer">
        {link.replace("https://", "")}
      </a>
      <button type="button" className="btn btn--xs btn--soft press" onClick={copy}>
        {copied ? "نُسخ ✓" : "نسخ"}
      </button>
      <a className="btn btn--xs press ivp__wa" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
        واتساب
      </a>
      <a className="btn btn--xs btn--ghost press" href={`${invite.path(slug || undefined)}?preview=1`} target="_blank" rel="noopener noreferrer">
        معاينة
      </a>
      <button type="button" className="btn btn--xs btn--ghost press" onClick={() => setQr(true)}>
        QR
      </button>
      {qr ? <QrDialog link={link} to={to} theme={theme} config={config} logoUrl={invite.logoUrl(logo)} message={message} onClose={() => setQr(false)} /> : null}
    </div>
  );
}

function GuestEditor({ draft, config, onClose, onSaved }: { draft: Draft; config: InviteConfig; onClose: () => void; onSaved: () => void }) {
  const invite = useInvite();
  const parties = openParties(config);
  const [d, setD] = useState<Draft>(draft);
  const [slugTouched, setSlugTouched] = useState(Boolean(draft.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setD((current) => ({ ...current, [key]: value }));
  const base = d.slug.replace(/-+$/, "");
  const fullSlug = d.suffix ? `${base}-${d.suffix}` : d.slug;

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(invite.api("guests"), {
        method: d.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...d, slug: fullSlug, suffix: undefined, theme: d.theme || null }),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(body.error ?? "failed");
      onSaved();
    } catch (failure) {
      setError(ERRORS[(failure as Error).message] ?? "تعذّر الحفظ، حاول مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card card--pad ivp__editor" onSubmit={save}>
      <h3>{d.id ? "تعديل الدعوة" : "دعوة جديدة"}</h3>
      <div className="ivp__grid">
        <label className="field">
          <span className="field__label">الاسم</span>
          <input
            className="input"
            value={d.name}
            onChange={(e) => {
              const name = e.target.value;
              setD((current) => ({ ...current, name, slug: slugTouched ? current.slug : suggestSlug(name) }));
            }}
            placeholder="هيفاء"
            required
            maxLength={80}
            autoFocus
          />
        </label>
        <label className="field">
          <span className="field__label">
            اللقب <span className="muted">(اختياري)</span>
          </span>
          <input className="input" list="ivp-honorifics" value={d.honorific} onChange={(e) => set("honorific", e.target.value)} placeholder="الآنسة" maxLength={30} />
          <datalist id="ivp-honorifics">
            {HONORIFICS.map((h) => (
              <option key={h} value={h} />
            ))}
          </datalist>
        </label>
        <label className="field ivp__wide">
          <span className="field__label">الرابط</span>
          <span className="ivp__slug" dir="ltr">
            <span>{invite.address}/</span>
            <input
              className="input"
              value={d.slug}
              onChange={(e) => {
                setSlugTouched(true);
                set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
              }}
              placeholder="haifa"
              required
              maxLength={d.suffix ? SLUG_BASE_MAX : 40}
              spellCheck={false}
              autoCapitalize="off"
            />
            {d.suffix ? <span className="ivp__suffix">-{d.suffix}</span> : null}
          </span>
          {d.suffix ? (
            <span className="hint">
              الجزء الأخير «{d.suffix}» عشوائي حتى لا يستطيع أحد تخمين الرابط. الرابط النهائي: <bdi dir="ltr">{invite.address}/{fullSlug}</bdi>
            </span>
          ) : null}
        </label>
        {parties.length > 1 ? (
          <div className="field ivp__wide">
            <span className="field__label">المكان الذي يظهر في دعوته</span>
            <div className="seg" role="group" aria-label="المكان">
              {(["men", "women", "both"] as Parties[]).map((p) => (
                <button key={p} type="button" className="press" aria-pressed={d.parties === p} onClick={() => set("parties", p)}>
                  {partyLabel(config, p)}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <label className="field">
          <span className="field__label">ثيم خاص بهذا المدعو</span>
          <select className="select" value={d.theme} onChange={(e) => set("theme", e.target.value as InviteTheme | "")}>
            <option value="">ثيم الدعوة العام ({THEME_LABELS[config.theme]})</option>
            {INVITE_THEMES.map((t) => (
              <option key={t} value={t}>
                {THEME_LABELS[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="field ivp__wide">
          <span className="field__label">
            كلمة خاصة <span className="muted">(اختياري، تحل محل الجملة العامة)</span>
          </span>
          <textarea className="textarea" value={d.note} onChange={(e) => set("note", e.target.value)} placeholder={config.personalLine} maxLength={300} rows={2} />
        </label>
      </div>
      {error ? <p className="error-text">{error}</p> : null}
      <div className="message__actions">
        <button type="submit" className="btn btn--sm press" disabled={busy}>
          {busy ? "جارٍ الحفظ…" : "حفظ"}
        </button>
        <button type="button" className="btn btn--sm btn--ghost press" onClick={onClose}>
          إلغاء
        </button>
      </div>
    </form>
  );
}
