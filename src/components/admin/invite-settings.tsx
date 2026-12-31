"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { LiveMessage } from "@/components/invite/live";
import {
  addressee,
  arabicDigits,
  arabicTokens,
  FONT_LABELS,
  INVITE_FONTS,
  INVITE_METALS,
  INVITE_STATUSES,
  INVITE_THEMES,
  METAL_LABELS,
  metalColor,
  OCCASIONS,
  openParties,
  PARTY_KEYS,
  RULE_ICONS,
  splitTemplate,
  THEME_LABELS,
  THEME_SWATCHES,
  TOKENS,
  tokenValue,
  type InviteConfig,
  type InviteEvent,
  type InviteFont,
  type PartyKey,
  type RuleIcon,
  type TokenKey,
} from "@/lib/invite";
import { MAIN_INVITE } from "@/lib/invite-domains";
import { BACKDROP_LABELS, hasLook, isReady, LOOK_KEYS, SECTIONS } from "@/lib/invite-looks";
import { DIVIDER_LABELS, EMBLEM_LABELS, FRAME_LABELS, type InviteStyle } from "@/lib/invite-style";
import { TEXT_KEYS, textDef, type TextGroup, type TextKey } from "@/lib/invite-texts";
import { useInvite } from "./invite-context";
import { BackdropPicker, LooksEditor, useMedia } from "./invite-looks";
import { LogoField, ShareField, SongField } from "./invite-media";
import { OrderEditor, OwnColors, ShapesEditor } from "./invite-shapes";

const STATUS_LABEL = { auto: "تلقائي", live: "مفعّلة دائماً", ended: "منتهية" } as const;

const RULE_ICON_LABEL: Record<RuleIcon, string> = {
  child: "بدون أطفال",
  smoke: "بدون أراكيل",
  heart: "قلب",
  clock: "ساعة",
  camera: "كاميرا",
  gift: "هدية",
};

export const PARTY_FALLBACK: Record<PartyKey, string> = { men: "المكان الأول", women: "المكان الثاني" };

/** What an invitation's own details can fill in; the guest's only where a guest is known. */
const DETAIL_TOKENS: TokenKey[] = ["occasion", "groom", "bride", "groomFather", "brideFather", "families", "date"];

/** The settings whose text may carry tokens, shown to the owner in their Arabic form. */
const TOKEN_FIELDS = [
  "opening", "invitationLine", "personalLine", "closing", "shareMessage", "generalTitle", "generalLine", "splashTitle", "splashText",
  "endedTitle", "endedText", "galleryTitle", "inviteGalleryTitle", "blessingText", "contractCaption", "contactTitle", "contactText", "notesTitle",
] as const satisfies readonly (keyof InviteConfig)[];

function forEditing(config: InviteConfig): InviteConfig {
  const next = { ...config, texts: { ...config.texts } };
  for (const key of TOKEN_FIELDS) next[key] = arabicTokens(config[key]);
  for (const key of TEXT_KEYS) next.texts[key] = arabicTokens(config.texts[key]);
  return next;
}

type Images = { logo: string | null; share: string | null };

export function SettingsView({
  config,
  setConfig,
  images,
  setImages,
}: {
  config: InviteConfig;
  setConfig: (c: InviteConfig) => void;
  images: Images;
  setImages: (change: Partial<Images>) => void;
}) {
  const invite = useInvite();
  const saved = useMemo(() => forEditing(config), [config]);
  const [c, setC] = useState<InviteConfig>(saved);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  /** Goes up with every save, so the link picture is drawn again. */
  const [saves, setSaves] = useState(0);
  const [section, setSection] = useState("iv-hero");
  const dirty = JSON.stringify(c) !== JSON.stringify(saved);

  const set = <K extends keyof InviteConfig>(key: K, value: InviteConfig[K]) => setC((current) => ({ ...current, [key]: value }));
  const setStyle = (change: Partial<InviteStyle>) => setC((current) => ({ ...current, style: { ...current.style, ...change } }));
  const setText = (key: TextKey, value: string) => setC((current) => ({ ...current, texts: { ...current.texts, [key]: value } }));
  const setEvent = <K extends keyof InviteEvent>(party: PartyKey, key: K, value: InviteEvent[K]) =>
    setC((current) => ({ ...current, events: { ...current.events, [party]: { ...current.events[party], [key]: value } } }));

  // Leaving with unsaved edits asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save() {
    setStatus("saving");
    try {
      const response = await fetch(invite.api("config"), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: c }),
      });
      const body = (await response.json()) as { config?: InviteConfig };
      if (!response.ok || !body.config) throw new Error("failed");
      setConfig(body.config);
      setC(forEditing(body.config));
      setSaves((n) => n + 1);
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }

  /** A plain setting. */
  const text = (key: { [K in keyof InviteConfig]: InviteConfig[K] extends string ? K : never }[keyof InviteConfig], label: string, hint?: string) => (
    <label className="field">
      <span className="field__label">{label}</span>
      <input className="input" value={c[key]} onChange={(e) => set(key, e.target.value as never)} />
      {hint ? <span className="hint">{hint}</span> : null}
    </label>
  );
  /** A setting that may name the couple, the occasion… */
  const phrase = (key: (typeof TOKEN_FIELDS)[number], label: string, hint?: string, long = false, tokens = DETAIL_TOKENS) => (
    <TokenField label={label} hint={hint} long={long} value={c[key]} onChange={(v) => set(key, v)} config={c} tokens={tokens} />
  );
  /** The small phrases of one part of the page. */
  const phrases = (group: TextGroup, skip: TextKey[] = []) =>
    TEXT_KEYS.filter((key) => textDef(key).group === group && !skip.includes(key)).map((key) => {
      const d = textDef(key);
      const tokens: TokenKey[] = key === "footer" ? ["site", ...DETAIL_TOKENS] : key === "shareGuestTitle" ? ["name", ...DETAIL_TOKENS] : DETAIL_TOKENS;
      return (
        <TokenField
          key={key}
          label={d.label}
          hint={d.hint ?? (d.needed ? `فارغ = «${d.value}»` : "فارغ = لا يظهر")}
          long={d.long}
          value={c.texts[key]}
          placeholder={d.value}
          onChange={(v) => setText(key, v)}
          config={c}
          tokens={tokens}
        />
      );
    });
  const check = (key: { [K in keyof InviteConfig]: InviteConfig[K] extends boolean ? K : never }[keyof InviteConfig], label: string) => (
    <label className="ivp__check ivp__wide">
      <input type="checkbox" checked={c[key]} onChange={(e) => set(key, e.target.checked as never)} /> {label}
    </label>
  );

  const media = useMedia();
  const looked = LOOK_KEYS.filter((key) => hasLook(c.looks[key])).length;
  const parties = openParties(c);
  const partyName = (party: PartyKey) => c.events[party].title || PARTY_FALLBACK[party];
  const date = tokenValue("date", c);
  /** Which sections have something to show; the photos are kept apart from the settings, so theirs is only said there. */
  const shows = { words: true, when: Boolean(date), venues: parties.length > 0, photos: true, notes: c.rules.length > 0, rsvp: c.rsvpEnabled, contact: c.contactEnabled && c.contacts.length > 0 };

  return (
    <div className="ivp__studio">
      <div className="ivp__settings">
        <Section title="المناسبة والاسمان" note={`${c.occasion} · ${c.groomShort} ♥ ${c.brideDisplay}`} at="iv-hero" go={setSection} open>
          <div className="field ivp__wide">
            <label className="field">
              <span className="field__label">المناسبة</span>
              <input className="input" value={c.occasion} onChange={(e) => set("occasion", e.target.value)} placeholder="حفل خطوبة" />
            </label>
            <div className="ivp__chips" role="group" aria-label="مناسبات جاهزة">
              {OCCASIONS.map((o) => (
                <button key={o} type="button" className="ivp__chip press" aria-pressed={c.occasion === o} onClick={() => set("occasion", o)}>
                  {o}
                </button>
              ))}
            </div>
            <span className="hint">تتبدّل وحدها في كل جملة فيها {"{المناسبة}"}: البطاقة الأولى، شاشة الترحيب، رسالة واتساب، وعنوان الرابط.</span>
          </div>
          {text("groomShort", "اسم العريس", "الاسم الكبير في البطاقة الأولى")}
          {text("brideDisplay", "اسم العروس", "اسمها، أو «كريمته» إن لم ترغبوا بإظهاره")}
          {text("groomName", "الاسم الكامل للعريس", "لا يظهر إلا حيث تكتبون {الاسم الكامل للعريس}")}
          {text("families", "العائلتان", "في آخر الدعوة، مثل: آل فلان · آل فلان")}
          {phrases("words", ["forLine", "heroTap", "footer", "credit"])}
        </Section>

        <Section title="الأهل" note={[c.groomFather, c.brideFather].filter(Boolean).join(" · ")} at="iv-words" go={setSection}>
          {text("groomFatherTitle", "لقب والد العريس", "مثل: السيد، الحاج، الدكتور، أو فارغ")}
          <div className="field">
            {text("groomFather", "اسم والد العريس")}
            {check("groomFatherDeceased", "متوفى")}
          </div>
          {text("brideFatherTitle", "لقب والد العروس")}
          <div className="field">
            {text("brideFather", "اسم والد العروس")}
            {check("brideFatherDeceased", "متوفى")}
          </div>
          {text("deceasedLabel", "العبارة بعد اسم المتوفى", "بخط أصغر، مثل: رحمه الله")}
        </Section>

        <Section title="نص الدعوة" note={c.opening} at="iv-words" go={setSection}>
          {phrase("opening", "الافتتاحية", undefined, true)}
          {phrase("invitationLine", "جملة الدعوة", "الأسماء فيها تظهر بخط الأسماء المميّز.", true)}
          {phrase("personalLine", "الكلمة العامة للمدعوين", "لكل مدعو يمكن كتابة كلمة خاصة بدلاً منها.", true)}
          {phrase("closing", "الختام", undefined, true)}
          {phrases("words", invite.id === MAIN_INVITE ? ["kicker"] : ["kicker", "credit"])}
        </Section>

        <Section title="الموعد" note={date} at="iv-when" go={setSection}>
          <label className="field">
            <span className="field__label">التاريخ والساعة، بتوقيت المكان</span>
            <input className="input" type="datetime-local" value={c.startsAt} onChange={(e) => set("startsAt", e.target.value)} />
          </label>
          <label className="field">
            <span className="field__label">فرق توقيت المكان عن UTC</span>
            <select className="select" value={c.utcOffset} onChange={(e) => set("utcOffset", e.target.value)}>
              {[...new Set(["+03:00", "+02:00", "+04:00", "+01:00", "+00:00", c.utcOffset])].map((o) => (
                <option key={o} value={o}>
                  {o}
                  {o === "+03:00" ? " (سوريا)" : ""}
                </option>
              ))}
            </select>
          </label>
          {check("monthEnabled", "تقويم الشهر كاملاً، بدل خمسة أيام حول الموعد")}
          {check("hijriEnabled", "إظهار التاريخ الهجري")}
          {check("countdownEnabled", "إظهار العدّاد التنازلي")}
          {phrases("when")}
        </Section>

        <Section title="الأماكن" note={parties.length ? parties.map(partyName).join(" · ") : "بلا أماكن"} at="iv-venues" go={setSection}>
          {PARTY_KEYS.map((party) => {
            const event = c.events[party];
            const field = (key: "title" | "venue" | "address" | "note", label: string, placeholder?: string) => (
              <label className={`field${key === "note" ? " ivp__wide" : ""}`}>
                <span className="field__label">{label}</span>
                <input className="input" value={event[key]} onChange={(e) => setEvent(party, key, e.target.value)} placeholder={placeholder} />
              </label>
            );
            return (
              <div key={party} className="ivp__place ivp__wide" data-off={!event.enabled || undefined}>
                <label className="ivp__check ivp__place-head">
                  <input type="checkbox" checked={event.enabled} onChange={(e) => setEvent(party, "enabled", e.target.checked)} />
                  <strong>{partyName(party)}</strong>
                  <span className="muted small">{event.enabled ? "ظاهر في الدعوة" : "محذوف من الدعوة، وبياناته محفوظة هنا"}</span>
                </label>
                {event.enabled ? (
                  <div className="ivp__grid">
                    {field("title", "العنوان", "مثل: حفل النساء، أو فارغ")}
                    {field("venue", "اسم المكان")}
                    {field("address", "العنوان التفصيلي")}
                    <label className="field ivp__wide">
                      <span className="field__label">رابط الموقع على الخريطة</span>
                      <input className="input" dir="ltr" type="url" value={event.mapUrl} onChange={(e) => setEvent(party, "mapUrl", e.target.value)} placeholder="https://maps.app.goo.gl/…" />
                      <span className="hint">من خرائط Google: شارك، ثم نسخ الرابط. الزر يفتحه، وتظهر معه خريطة صغيرة بعد الحفظ إن كان في الرابط إحداثيات المكان.</span>
                    </label>
                    {field("note", "ملاحظة (اختياري)", "مثلاً: يوجد موقف سيارات بجانب الصالة")}
                  </div>
                ) : null}
              </div>
            );
          })}
          {phrases("venues", parties.length > 1 ? ["venuesTitleOne"] : ["venuesTitleTwo", "venuesNote"])}
        </Section>

        <Section title="الألوان والخطوط" note={`${THEME_LABELS[c.theme]} · ${FONT_LABELS[c.font]}`} at="iv-hero" go={setSection}>
          <Picker label="الألوان">
            {INVITE_THEMES.map((t) => (
              <Pick key={t} on={c.theme === t} onPick={() => set("theme", t)}>
                <Swatches colors={[THEME_SWATCHES[t][0], THEME_SWATCHES[t][1], metalColor(c.metal, t)]} />
                <strong>{THEME_LABELS[t]}</strong>
              </Pick>
            ))}
          </Picker>
          <Picker label="لون الزخارف: الإطار والخطوط والقلب">
            {INVITE_METALS.map((m) => (
              <Pick key={m} on={c.metal === m} onPick={() => set("metal", m)}>
                <Swatches colors={[metalColor(m, c.theme)]} />
                <strong>{METAL_LABELS[m]}</strong>
              </Pick>
            ))}
          </Picker>
          <OwnColors style={c.style} theme={{ main: THEME_SWATCHES[c.theme][1], trim: metalColor(c.metal, c.theme) }} onChange={setStyle} />
          <FontPicker label="خط الدعوة" value={c.font} onPick={(f) => f && set("font", f)} sample={`${c.groomShort} ♥ ${c.brideDisplay}`} />
          <FontPicker label="خط الأسماء والعناوين" value={c.nameFont} onPick={(f) => set("nameFont", f)} sample={`${c.groomShort} ♥ ${c.brideDisplay}`} follow />
        </Section>

        <Section title="الأشكال والزخارف" note={`${EMBLEM_LABELS[c.style.emblem]} · ${FRAME_LABELS[c.style.frame]} · ${DIVIDER_LABELS[c.style.divider]}`} at="" go={setSection}>
          <ShapesEditor style={c.style} onChange={setStyle} go={setSection} />
        </Section>

        <Section title="ترتيب الأقسام" note={c.style.order.map((key) => SECTIONS[key].label).join(" · ")} at="" go={setSection}>
          <OrderEditor order={c.style.order} hidden={(key) => !shows[key]} onChange={setStyle} go={setSection} />
        </Section>

        <Section
          title="الخلفيات والفيديو"
          note={c.looks.page.bg ? (isReady(c.looks.page.bg) ? BACKDROP_LABELS[c.looks.page.bg] : "خلفية لكل الدعوة") : looked ? `${arabicDigits(looked)} من الأقسام لها شكلها` : "لكل قسم خلفيته وثيمه"}
          at="iv-hero"
          go={setSection}
        >
          <LooksEditor config={c} media={media} onChange={(looks) => set("looks", looks)} go={setSection} />
        </Section>

        <Section title="الشعار وصورة الرابط" note={images.logo ? "شعاركم" : "خاتمان متشابكان"} at="iv-hero" go={setSection}>
          <LogoField
            version={images.logo}
            tint={c.logoTint}
            theme={c.theme}
            setTint={(on) => set("logoTint", on)}
            onUploaded={(version, tint) => {
              setImages({ logo: version });
              if (tint === null) return;
              // Already saved with the picture; only the editor needs telling.
              setConfig({ ...config, logoTint: tint });
              set("logoTint", tint);
            }}
          />
          <ShareField
            version={images.share}
            // Drawn from what is saved, so it changes with a save, a logo or an upload.
            stamp={`${saves}-${images.logo}-${images.share}-${config.logoTint}`}
            title={plain(c.texts.shareTitle, c)}
            text={plain(c.texts.shareText, c) || [plain(c.invitationLine, c), date].filter(Boolean).join(" · ")}
            onChange={(version) => setImages({ share: version })}
          />
          {phrases("share")}
        </Section>

        <Section title="الأغنية" at="" go={setSection}>
          <SongField />
        </Section>

        <Section title="افتتاح الدعوة" note={c.entrance.kind === "film" ? "فيديو" : "شاشة الترحيب والظرف"} at="" go={setSection}>
          <div className="field ivp__wide">
            <div className="seg" role="group" aria-label="كيف تُفتح الدعوة">
              <button type="button" className="press" aria-pressed={c.entrance.kind === "envelope"} onClick={() => set("entrance", { ...c.entrance, kind: "envelope" })}>
                ظرف
              </button>
              <button type="button" className="press" aria-pressed={c.entrance.kind === "film"} onClick={() => set("entrance", { kind: "film", bg: c.entrance.bg || "film-night" })}>
                فيديو
              </button>
            </div>
            <span className="hint">
              {c.entrance.kind === "film"
                ? "أول لقطة من الفيديو تظهر خلف الاسمين وزر الفتح. يكبس الضيف فيعمل الفيديو وحده على كامل الشاشة، حتى ١٢ ثانية، ثم تظهر الدعوة. من كان إنترنته بطيئاً لا ينتظر: تفتح الدعوة على صورة الفيديو. مع أغنية يبقى الفيديو صامتاً، ومن دونها يُسمع صوته."
                : "شاشة ترحيب باسم الضيف، ثم ظرف مختوم يفتحه بلمسة."}
            </span>
          </div>
          {c.entrance.kind === "film" ? <BackdropPicker films value={c.entrance.bg} onPick={(bg) => set("entrance", { kind: "film", bg })} media={media} /> : null}
          {phrase("generalTitle", "عنوان الرابط العام", "مثل: دعوة خاصة")}
          {phrase("generalLine", "السطر تحته", "مثل: لحضور {المناسبة}")}
          {phrase("splashTitle", "العنوان فوق اسم المدعو", "مثل: تمّت دعوتك")}
          {c.entrance.kind === "film" ? null : phrase("splashText", "كلمة الترحيب", undefined, true)}
          {phrases("opening", c.entrance.kind === "film" ? ["splashGuestLine", "splashSkip", "envelopeLabel", "envelopeHint"] : ["filmButton"])}
          <a className="btn btn--xs btn--ghost press" href={`${invite.path()}?preview=1`} target="_blank" rel="noopener noreferrer">
            جرّب الافتتاح كما يراه الضيف (المحفوظ)
          </a>
        </Section>

        <Section title="تأكيد الحضور" note={!c.rsvpEnabled ? "مخفي" : c.rsvpOpen ? "مفتوح" : "مغلق"} at="iv-rsvp" go={setSection}>
          {check("rsvpEnabled", "إظهار قسم تأكيد الحضور في الدعوة")}
          {c.rsvpEnabled ? (
            <>
              {check("rsvpOpen", "استقبال الردود مفتوح")}
              {check("coupleArtEnabled", "رسم العروسين (ظل أسود بسيط) فوق القسم")}
              {phrases("rsvp")}
            </>
          ) : null}
        </Section>

        <Section title="ملاحظات للضيوف" note={c.rules.map((r) => r.title).join(" · ") || "لا ملاحظات"} at="iv-notes" go={setSection}>
          {phrase("notesTitle", "عنوان القسم", "مثل: ملاحظة")}
          <div className="ivp__rules ivp__wide">
            {c.rules.map((rule, i) => {
              const change = (part: Partial<typeof rule>) => set("rules", c.rules.map((r, j) => (j === i ? { ...r, ...part } : r)));
              return (
                <div key={i} className="ivp__rule">
                  <select className="select" value={rule.icon} onChange={(e) => change({ icon: e.target.value as RuleIcon })} aria-label="الأيقونة">
                    {RULE_ICONS.map((icon) => (
                      <option key={icon} value={icon}>
                        {RULE_ICON_LABEL[icon]}
                      </option>
                    ))}
                  </select>
                  <input className="input" value={rule.title} onChange={(e) => change({ title: e.target.value })} placeholder="العنوان" aria-label="العنوان" />
                  <input className="input ivp__rule-text" value={rule.text} onChange={(e) => change({ text: e.target.value })} placeholder="النص" aria-label="النص" />
                  <button type="button" className="btn btn--xs btn--danger-soft press" onClick={() => set("rules", c.rules.filter((_, j) => j !== i))}>
                    حذف
                  </button>
                </div>
              );
            })}
            {c.rules.length < 6 ? (
              <button type="button" className="btn btn--xs btn--soft press" onClick={() => set("rules", [...c.rules, { icon: "heart", title: "", text: "" }])}>
                + إضافة ملاحظة
              </button>
            ) : null}
          </div>
        </Section>

        <Section title="أرقام للتواصل" note={c.contactEnabled ? c.contacts.map((p) => p.name || p.phone).join(" · ") || "بلا أرقام" : "مخفي"} at="iv-contact" go={setSection}>
          {check("contactEnabled", "إظهار قسم التواصل")}
          {phrase("contactTitle", "العنوان")}
          {phrase("contactText", "الكلمة", undefined, true)}
          <div className="ivp__wide ivp__contacts">
            {c.contacts.map((person, i) => {
              const change = (part: Partial<typeof person>) => set("contacts", c.contacts.map((p, j) => (j === i ? { ...p, ...part } : p)));
              return (
                <div key={i} className="ivp__contact">
                  <input className="input" value={person.name} onChange={(e) => change({ name: e.target.value })} placeholder="الاسم" aria-label="الاسم" />
                  <input className="input" dir="ltr" type="tel" value={person.phone} onChange={(e) => change({ phone: e.target.value })} placeholder="+963…" aria-label="رقم واتساب" />
                  <button type="button" className="btn btn--xs btn--danger-soft press" onClick={() => set("contacts", c.contacts.filter((_, j) => j !== i))}>
                    حذف
                  </button>
                </div>
              );
            })}
            {c.contacts.length < 4 ? (
              <button type="button" className="btn btn--xs btn--soft press" onClick={() => set("contacts", [...c.contacts, { name: "", phone: "" }])}>
                + إضافة شخص
              </button>
            ) : null}
            <span className="hint">الرقم مع رمز الدولة. زر «واتساب» يفتح محادثة معه مباشرة.</span>
          </div>
        </Section>

        <Section
          title="آية ودعاء ورسوم"
          note={[c.verseEnabled && "الآية", c.contractEnabled && "عقد القران", c.blessingEnabled && "الدعاء"].filter(Boolean).join(" · ") || "مخفية"}
          at="iv-words"
          go={setSection}
        >
          {check("verseEnabled", "الآية في إطار مزخرف أعلى نص الدعوة")}
          <label className="field ivp__wide">
            <span className="field__label">نص الآية</span>
            <textarea className="textarea ivp__short" rows={2} value={c.verseText} onChange={(e) => set("verseText", e.target.value)} />
          </label>
          {text("verseRef", "المرجع")}
          {check("contractEnabled", "رمز عقد القران (لفافة بختم وريشة) تحت جملة الدعوة")}
          {phrase("contractCaption", "العبارة تحته")}
          {check("blessingEnabled", "الدعاء قبل الختام، ومعه الرسم المختار في «الأشكال والزخارف»")}
          {phrase("blessingText", "الدعاء", undefined, true)}
        </Section>

        <Section title="رسالة واتساب" at="" go={setSection}>
          {phrase("shareMessage", "الرسالة التي تُرسل مع رابط كل مدعو", undefined, true, ["name", "link", ...DETAIL_TOKENS])}
        </Section>

        <Section title="بعد الحفل" note={STATUS_LABEL[c.status]} at="" go={setSection}>
          <div className="field ivp__wide">
            <div className="seg" role="group" aria-label="حالة الصفحة">
              {INVITE_STATUSES.map((st) => (
                <button key={st} type="button" className="press" aria-pressed={c.status === st} onClick={() => set("status", st)}>
                  {STATUS_LABEL[st]}
                </button>
              ))}
            </div>
            <span className="hint">تلقائي: الدعوة تعمل حتى نهاية يوم الحفل، ثم تظهر صفحة شكر وحدها. «منتهية» تُظهرها الآن.</span>
          </div>
          {phrase("endedTitle", "عنوان صفحة الشكر", "مثل: تمّ الفرح")}
          {phrase("endedText", "كلمة الشكر", undefined, true)}
          {check("galleryEnabled", "عرض الصور تحتها")}
          {phrase("galleryTitle", "عنوان الصور في صفحة الشكر")}
          {phrase("inviteGalleryTitle", "عنوان الصور داخل الدعوة", "لا يظهر القسم ما لم تُرفع صور للدعوة")}
          <a className="btn btn--xs btn--ghost press" href={`${invite.path()}?preview=1&ended=1`} target="_blank" rel="noopener noreferrer">
            معاينة صفحة الشكر (المحفوظ)
          </a>
        </Section>
      </div>

      <LivePreview config={c} logoUrl={invite.logoUrl(images.logo)} section={section}>
        <div className="ivp__savebar" data-dirty={dirty || undefined}>
          <span className="small">
            {status === "saving" ? "جارٍ الحفظ…" : status === "error" ? "تعذّر الحفظ، حاولوا من جديد" : dirty ? "تعديلات غير محفوظة" : status === "saved" ? "تم الحفظ ✓ ظاهر الآن في الدعوة" : "لا تعديلات"}
          </span>
          <div className="message__actions">
            <button type="button" className="btn btn--sm btn--ghost press" disabled={!dirty} onClick={() => setC(saved)}>
              تراجع
            </button>
            <button type="button" className="btn btn--sm press" disabled={!dirty || status === "saving"} onClick={save}>
              حفظ
            </button>
          </div>
        </div>
      </LivePreview>
    </div>
  );
}

const plain = (line: string, config: InviteConfig) =>
  splitTemplate(line)
    .map((part) => (typeof part === "string" ? part : "key" in part ? tokenValue(part.key, config) : ""))
    .join("");

/** One part of the invitation. Opening it brings that part up in the preview. */
function Section({ title, note, at, go, open, children }: { title: string; note?: string; at: string; go: (section: string) => void; open?: boolean; children: ReactNode }) {
  return (
    <details className="card ivp__sec" open={open} onToggle={(e) => e.currentTarget.open && at && go(at)}>
      <summary className="press">
        <strong>{title}</strong>
        {note ? <span className="muted small">{note}</span> : null}
      </summary>
      <div className="ivp__grid ivp__sec-body">{children}</div>
    </details>
  );
}

/** Stand-ins for a guest, so a phrase that names one reads whole. */
const SAMPLE = { name: addressee({ honorific: "الآنسة", name: "هيفاء" }), link: "الرابط" };

/**
 * A phrase that can carry the invitation's own details. They are added with a
 * tap, in Arabic braces, and the line under the field reads the phrase out
 * with the real names in it — so {والد العريس} is never mistaken for the groom.
 */
function TokenField({
  label,
  hint,
  long = false,
  value,
  placeholder,
  onChange,
  config,
  tokens,
}: {
  label: string;
  hint?: string;
  long?: boolean;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
  config: InviteConfig;
  tokens: TokenKey[];
}) {
  const { address } = useInvite();
  const ref = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  const parts = splitTemplate(value);
  const unknown = parts.flatMap((part) => (typeof part !== "string" && "unknown" in part ? [part.unknown] : []));

  function insert(key: TokenKey) {
    const token = `{${TOKENS.find((t) => t.key === key)!.ar}}`;
    const field = ref.current;
    const from = field?.selectionStart ?? value.length;
    const to = field?.selectionEnd ?? from;
    onChange(value.slice(0, from) + token + value.slice(to));
    window.requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(from + token.length, from + token.length);
    });
  }

  const props = {
    ref,
    value,
    placeholder,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
  };

  return (
    <div className={`field ivp__phrase${long ? " ivp__wide" : ""}`}>
      <label className="field">
        <span className="field__label">{label}</span>
        {long ? <textarea className="textarea ivp__short" rows={2} {...props} /> : <input className="input" {...props} />}
      </label>
      <div className="ivp__chips ivp__chips--tokens" role="group" aria-label="إضافة من بيانات الدعوة">
        {tokens.map((key) => (
          // Pressing keeps the field's cursor, so the word lands where it was.
          <button key={key} type="button" className="ivp__chip press" onMouseDown={(e) => e.preventDefault()} onClick={() => insert(key)}>
            + {TOKENS.find((t) => t.key === key)!.ar}
          </button>
        ))}
      </div>
      {parts.some((part) => typeof part !== "string") ? (
        <p className="ivp__reads small">
          <span className="muted">تظهر هكذا: </span>
          {parts.map((part, i) =>
            typeof part === "string" ? part : "key" in part ? <b key={i}>{tokenValue(part.key, config, { ...SAMPLE, site: address }) || "—"}</b> : null,
          )}
        </p>
      ) : null}
      {unknown.length ? <p className="error-text">{unknown.join("، ")} غير معروفة ولن تظهر في الدعوة. أضيفوها من الأزرار فوق.</p> : null}
      {hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

const Swatches = ({ colors }: { colors: string[] }) => (
  <span className="look__swatches" aria-hidden="true">
    {colors.map((color, i) => (
      <span key={i} style={{ background: color }} />
    ))}
  </span>
);

const Picker = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="field ivp__wide">
    <span className="field__label">{label}</span>
    <div className="ivp__picks" role="radiogroup" aria-label={label}>
      {children}
    </div>
  </div>
);

const Pick = ({ on, onPick, children }: { on: boolean; onPick: () => void; children: ReactNode }) => (
  <button type="button" role="radio" aria-checked={on} className="ivp__pickone press" onClick={onPick}>
    {children}
  </button>
);

function FontPicker({ label, value, onPick, sample, follow }: { label: string; value: InviteFont | ""; onPick: (font: InviteFont | "") => void; sample: string; follow?: boolean }) {
  return (
    <Picker label={label}>
      {follow ? (
        <Pick on={value === ""} onPick={() => onPick("")}>
          <strong>مثل خط الدعوة</strong>
        </Pick>
      ) : null}
      {INVITE_FONTS.map((f) => (
        <Pick key={f} on={value === f} onPick={() => onPick(f)}>
          <span className="ivp__font-sample" data-font={f}>
            {sample}
          </span>
          <span className="muted small">{FONT_LABELS[f]}</span>
        </Pick>
      ))}
    </Picker>
  );
}

/**
 * The invitation as it is being edited, in a phone beside the settings; on a
 * phone, a full screen behind the «معاينة» button. The bar under it (saving)
 * stays in reach either way.
 */
function LivePreview({ config, logoUrl, section, children }: { config: InviteConfig; logoUrl: string | null; section: string; children: ReactNode }) {
  const invite = useInvite();
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  /** On a small screen the page is only loaded once it is asked for. */
  const [wanted, setWanted] = useState(false);

  const post = useCallback((message: LiveMessage) => frame.current?.contentWindow?.postMessage(message, window.location.origin), []);

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1100px)");
    const check = () => wide.matches && setWanted(true);
    check();
    wide.addEventListener("change", check);
    return () => wide.removeEventListener("change", check);
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.source === frame.current?.contentWindow && (event.data as LiveMessage)?.type === "iv-ready") setReady(true);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => post({ type: "iv-config", config }), 120);
    return () => window.clearTimeout(timer);
  }, [ready, config, post]);

  useEffect(() => {
    if (ready) post({ type: "iv-look", logoUrl });
  }, [ready, logoUrl, post]);

  useEffect(() => {
    if (!ready || !section) return;
    // After the edit that came with it has been drawn.
    const timer = window.setTimeout(() => post({ type: "iv-goto", section }), 200);
    return () => window.clearTimeout(timer);
  }, [ready, section, open, post]);

  return (
    <aside className="ivp__live" data-open={open || undefined}>
      <div className="ivp__phone">
        {wanted ? <iframe ref={frame} src={`${invite.path()}?preview=1&live=1`} title="معاينة الدعوة" /> : null}
        {ready ? null : <span className="spinner ivp__phone-wait" aria-hidden="true" />}
      </div>
      <button
        type="button"
        className="btn btn--sm btn--soft press ivp__live-toggle"
        aria-expanded={open}
        onClick={() => {
          setWanted(true);
          setOpen((now) => !now);
        }}
      >
        {open ? "رجوع للتعديل" : "معاينة الدعوة"}
      </button>
      {children}
    </aside>
  );
}
