"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { INVITE_THEMES, metalColor, THEME_LABELS, THEME_SWATCHES, type InviteConfig, type InviteTheme } from "@/lib/invite";
import { firstFrame, prepareBackground } from "@/lib/invite-image-client";
import {
  applySet,
  BACKDROP_LABELS,
  backdropSrc,
  hasLook,
  isFilm,
  isUpload,
  LOOK_KEYS,
  LOOK_SETS,
  lookFor,
  OWN_CARD,
  READY_BACKDROPS,
  READY_FILMS,
  SECTIONS,
  type Look,
  type LookKey,
  type Mode,
} from "@/lib/invite-looks";
import { useInvite } from "./invite-context";

/* The editor's backgrounds: ready sets, then the page's and each section's own look. */

const LOOK_LABEL: Record<LookKey, string> = { page: "كل الدعوة", ...(Object.fromEntries(Object.entries(SECTIONS).map(([key, s]) => [key, s.label])) as Record<Exclude<LookKey, "page">, string>) };

const MODES: { mode: Mode; label: string }[] = [
  { mode: "", label: "حسب الضيف" },
  { mode: "light", label: "فاتح" },
  { mode: "dark", label: "غامق" },
];

type MediaFile = { ref: string; size: number };

const ERRORS: Record<string, string> = {
  bad_type: "الصيغ المقبولة: فيديو MP4 أو MOV، أو صورة JPG أو PNG أو WEBP.",
  too_large: "الفيديو أكبر من ٤٠ ميغابايت. قصّوه إلى ثوانٍ قليلة أو صغّروه.",
  too_many: "وصلتم إلى ٣٠ ملفاً. احذفوا ما لا تستعملونه.",
  in_use: "مستعمل في الدعوة. اختاروا خلفية غيره واحفظوا، ثم احذفوه.",
  decode: "تعذّرت قراءة الصورة. الصيغ المقبولة: JPG أو PNG أو WEBP.",
  decode_video: "لم يفتح هذا الفيديو في المتصفح. جرّبوا MP4 عادياً (H.264).",
  no_storage: "التخزين غير متاح الآن.",
};
const errorText = (failure: unknown) => ERRORS[(failure as Error).message] ?? "تعذّر الرفع، حاولوا مرة أخرى.";

/** Heavier than this, many guests will have gone past before it arrives. */
const HEAVY = 8 * 1024 * 1024;
const megabytes = (size: number) => `${(size / 1024 / 1024).toFixed(1)} ميغابايت`;

/** The invitation's own uploads, shared by every picker on the screen. */
export function useMedia() {
  const invite = useInvite();
  const list = invite.api("media");
  const [files, setFiles] = useState<MediaFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    void fetch(list, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ files: MediaFile[] }>) : { files: [] }))
      .then((b) => setFiles(b.files))
      .catch(() => undefined);
  }, [list]);

  const put = useCallback(async (url: string, body: Blob, type: string) => {
    const response = await fetch(url, { method: "PUT", headers: { "Content-Type": type }, body });
    const answer = (await response.json().catch(() => ({}))) as { file?: MediaFile; error?: string };
    if (!response.ok || !answer.file) throw new Error(answer.error ?? "failed");
    return answer.file;
  }, []);

  /** Uploads one, and answers its word for a background. */
  async function upload(file: File | undefined, onReady: (ref: string) => void) {
    if (!file) return;
    setError("");
    setNote("");
    setBusy(true);
    try {
      let saved: MediaFile;
      if (file.type.startsWith("video/") || /\.(mp4|mov|webm)$/i.test(file.name)) {
        if (file.size > 40 * 1024 * 1024) throw new Error("too_large");
        const { still, seconds } = await firstFrame(file);
        saved = await put(list, file, file.type || "video/mp4");
        await put(invite.api("media", { still: saved.ref }), still, "image/jpeg");
        if (saved.size > HEAVY || seconds > 25)
          setNote(`${megabytes(saved.size)}، ${Math.round(seconds)} ثانية. تظهر صورته أولاً ويعمل حين يكتمل تحميله عند الضيف. الأخف يصل أسرع: من ٥ إلى ١٥ ثانية، وأقل من ٨ ميغابايت.`);
      } else {
        saved = await put(list, await prepareBackground(file), "image/jpeg");
      }
      setFiles((now) => [saved, ...now]);
      onReady(saved.ref);
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  async function remove(ref: string) {
    if (!window.confirm("حذف هذا الملف نهائياً؟")) return;
    setError("");
    const response = await fetch(invite.api("media", { ref }), { method: "DELETE" }).catch(() => null);
    if (response?.ok) return setFiles((now) => now.filter((file) => file.ref !== ref));
    const body = (await response?.json().catch(() => null)) as { error?: string } | null;
    setError(ERRORS[body?.error ?? ""] ?? "تعذّر الحذف، حاولوا مرة أخرى.");
  }

  return { files, busy, error, note, upload, remove };
}
export type Media = ReturnType<typeof useMedia>;

/** One background, as a small tall picture of itself. */
function Tile({ bg, on, label, onPick, onRemove }: { bg: string; on: boolean; label: string; onPick: () => void; onRemove?: () => void }) {
  const { still } = backdropSrc(bg);
  return (
    <span className="ivl__tile" data-on={on || undefined}>
      <button type="button" role="radio" aria-checked={on} aria-label={label} className="press" data-bg={isUpload(bg) ? "upload" : bg || "none"} onClick={onPick}>
        {still ? (
          // eslint-disable-next-line @next/next/no-img-element -- small, and from the invitation's own files
          <img src={still} alt="" loading="lazy" />
        ) : null}
        {isFilm(bg) ? (
          <svg className="ivl__play" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <circle cx="12" cy="12" r="11" fill="rgb(0 0 0 / .55)" />
            <path d="M9.5 7.5v9l7-4.5z" fill="#fff" />
          </svg>
        ) : null}
      </button>
      <span className="ivl__tile-name">{label}</span>
      {onRemove ? (
        <button type="button" className="ivl__remove press" onClick={onRemove} aria-label={`حذف ${label}`}>
          ✕
        </button>
      ) : null}
    </span>
  );
}

/** Their own files first, then the ready-made ones. */
export function BackdropPicker({ value, onPick, media, films = false }: { value: string; onPick: (bg: string) => void; media: Media; films?: boolean }) {
  const own = media.files.filter((file) => !films || isFilm(file.ref));
  // One that came with a copied invitation is not among its files, and still in use.
  const shown = isUpload(value) && !own.some((file) => file.ref === value) ? [{ ref: value, size: 0 }, ...own] : own;
  return (
    <div className="field ivp__wide">
      <span className="field__label">{films ? "الفيديو" : "الخلفية"}</span>
      <div className="ivl__tiles" role="radiogroup" aria-label={films ? "الفيديو" : "الخلفية"}>
        <label className="ivl__tile ivl__upload" data-busy={media.busy || undefined}>
          <span className="press">{media.busy ? <span className="spinner" aria-hidden="true" /> : "+"}</span>
          <span className="ivl__tile-name">{media.busy ? "جارٍ الرفع…" : films ? "فيديو من عندكم" : "صورة أو فيديو"}</span>
          <input
            type="file"
            accept={films ? "video/mp4,video/quicktime,video/webm" : "image/*,video/mp4,video/quicktime,video/webm"}
            hidden
            disabled={media.busy}
            onChange={(e) => (void media.upload(e.target.files?.[0], onPick), (e.target.value = ""))}
          />
        </label>
        {films ? null : <Tile bg="" label="بلا خلفية" on={!value} onPick={() => onPick("")} />}
        {films ? null : <Tile bg="plain" label="لون الثيم" on={value === "plain"} onPick={() => onPick("plain")} />}
        {shown.map((file) => (
          <Tile key={file.ref} bg={file.ref} label={isFilm(file.ref) ? "فيديو" : "صورة"} on={value === file.ref} onPick={() => onPick(file.ref)} onRemove={file.size && value !== file.ref ? () => void media.remove(file.ref) : undefined} />
        ))}
        {(films ? READY_FILMS : READY_BACKDROPS).map((bg) => (
          <Tile key={bg} bg={bg} label={BACKDROP_LABELS[bg]} on={value === bg} onPick={() => onPick(bg)} />
        ))}
      </div>
      {media.note ? <p className="hint">{media.note}</p> : null}
      {media.error ? <p className="error-text">{media.error}</p> : null}
    </div>
  );
}

export function LooksEditor({ config, media, onChange, go }: { config: InviteConfig; media: Media; onChange: (looks: InviteConfig["looks"]) => void; go: (section: string) => void }) {
  const { looks } = config;
  const [key, setKey] = useState<LookKey>("hero");
  // The first card is framed until its look says otherwise.
  const look = key === "hero" && !hasLook(looks.hero) ? { ...looks.hero, card: true } : looks[key];
  const set = (change: Partial<Look<InviteTheme>>) => onChange({ ...looks, [key]: { ...look, ...change } });
  const pick = (next: LookKey) => {
    setKey(next);
    go(next === "page" ? "iv-hero" : SECTIONS[next].at);
  };
  const cardLabel = key === "hero" ? "إطار حول الاسمين" : "النص على بطاقة فوق الخلفية";

  return (
    <>
      <div className="field ivp__wide">
        <span className="field__label">أطقم جاهزة، بكبسة</span>
        <div className="ivl__sets">
          {LOOK_SETS.map((s) => (
            <button key={s.key} type="button" className="ivl__set press" data-set={s.key} onClick={() => onChange(applySet(looks, s))}>
              <strong>{s.label}</strong>
              <span>{s.hint}</span>
            </button>
          ))}
        </div>
        <span className="hint">الطقم بداية، وكل قسم يتعدّل بعده لوحده. القسم الذي فيه صورتكم أو فيديوكم يبقى كما هو.</span>
      </div>

      <div className="field ivp__wide">
        <span className="field__label">أي قسم تعدّلون؟</span>
        <div className="ivp__chips" role="group" aria-label="أقسام الدعوة">
          {LOOK_KEYS.map((k) => (
            <button key={k} type="button" className="ivp__chip press ivl__chip" aria-pressed={key === k} data-set={hasLook(looks[k]) || undefined} onClick={() => pick(k)}>
              {LOOK_LABEL[k]}
            </button>
          ))}
        </div>
      </div>

      <div className="ivl__panel ivp__wide">
        <strong className="ivl__panel-title">{LOOK_LABEL[key]}</strong>
        <BackdropPicker value={look.bg} onPick={(bg) => onChange({ ...looks, [key]: lookFor(key, bg, look) })} media={media} />

        {look.bg && look.bg !== "plain" ? (
          <label className="field">
            <span className="field__label">تهدئة الخلفية ليُقرأ النص: {look.shade}٪</span>
            <input className="ivl__range" type="range" min={0} max={90} step={5} value={look.shade} onChange={(e) => set({ shade: Number(e.target.value) })} />
          </label>
        ) : null}

        <Line label={key === "page" ? "الدعوة كلها" : "إضاءة القسم"}>
          <div className="seg" role="group" aria-label="فاتح أو غامق">
            {MODES.map(({ mode, label }) => (
              <button key={mode} type="button" className="press" aria-pressed={look.mode === mode} onClick={() => set({ mode })}>
                {label}
              </button>
            ))}
          </div>
        </Line>

        {key === "page" ? (
          <p className="hint">خلفية واحدة ثابتة وراء كل الأقسام. القسم الذي له خلفيته يظهر فوقها. لون الدعوة كلها من «الألوان والخطوط».</p>
        ) : (
          <>
            {OWN_CARD.includes(key) ? null : (
              <label className="ivp__check">
                <input type="checkbox" checked={look.card} onChange={(e) => set({ card: e.target.checked })} /> {cardLabel}
              </label>
            )}
            <Line label="ثيم القسم">
              <div className="ivl__themes" role="radiogroup" aria-label="ثيم القسم">
                <button type="button" role="radio" aria-checked={!look.theme} className="ivl__theme press" onClick={() => set({ theme: "" })}>
                  مثل الدعوة
                </button>
                {INVITE_THEMES.map((t) => (
                  <button key={t} type="button" role="radio" aria-checked={look.theme === t} className="ivl__theme press" onClick={() => set({ theme: t })}>
                    <span className="look__swatches" aria-hidden="true">
                      {[THEME_SWATCHES[t][0], THEME_SWATCHES[t][1], metalColor(config.metal, t)].map((color, i) => (
                        <span key={i} style={{ background: color }} />
                      ))}
                    </span>
                    {THEME_LABELS[t]}
                  </button>
                ))}
              </div>
            </Line>
          </>
        )}
      </div>
    </>
  );
}

const Line = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="field">
    <span className="field__label">{label}</span>
    {children}
  </div>
);
