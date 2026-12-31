"use client";

import { useEffect, useState } from "react";
import { Monogram } from "@/components/invite/monogram";
import { THEME_SWATCHES, type InviteTheme } from "@/lib/invite";
import { prepareLogo, prepareShare } from "@/lib/invite-image-client";
import { useInvite } from "./invite-context";

/* The editor's uploads: the logo, the link picture and the song. */

const IMAGE_ERRORS: Record<string, string> = {
  too_large: "الصورة كبيرة جداً حتى بعد التصغير.",
  bad_image: "الصيغ المقبولة: PNG أو JPG أو WEBP أو SVG.",
  decode: "تعذّرت قراءة الصورة. الصيغ المقبولة: PNG أو JPG أو WEBP أو SVG.",
};
const imageError = (failure: unknown) => IMAGE_ERRORS[(failure as Error).message] ?? "تعذّر الرفع، حاولوا مرة أخرى.";

async function putImage(url: string, body: object): Promise<string> {
  const response = await fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const answer = (await response.json().catch(() => ({}))) as { version?: string; error?: string };
  if (!response.ok || !answer.version) throw new Error(answer.error ?? "failed");
  return answer.version;
}

/** The mark on the envelope, the seal, the first card and the link picture. */
export function LogoField({
  version,
  tint,
  theme,
  setTint,
  onUploaded,
}: {
  version: string | null;
  tint: boolean;
  theme: InviteTheme;
  setTint: (on: boolean) => void;
  /** The new version, and whether its shape can be coloured (null: unchanged). */
  onUploaded: (version: string | null, tint: boolean | null) => void;
}) {
  const invite = useInvite();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [paper, main] = THEME_SWATCHES[theme];

  async function upload(file: File | undefined) {
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      const logo = await prepareLogo(file);
      onUploaded(await putImage(invite.api("image", { kind: "logo" }), logo), logo.tint);
    } catch (failure) {
      setError(imageError(failure));
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    if (!window.confirm("حذف الشعار والعودة إلى الخاتمين؟")) return;
    setBusy(true);
    const response = await fetch(invite.api("image", { kind: "logo" }), { method: "DELETE" }).catch(() => null);
    if (response?.ok) onUploaded(null, null);
    else setError("تعذّر الحذف، حاولوا مرة أخرى.");
    setBusy(false);
  }

  return (
    <div className="field ivp__wide">
      <span className="field__label">الشعار</span>
      <div className="ivp__logo">
        <div className="ivp__logo-preview" style={{ background: paper, ["--mono-ink" as string]: main }}>
          <Monogram logoUrl={invite.logoUrl(version)} tint={tint} />
        </div>
        <div className="ivp__logo-actions">
          <p className="muted small">يظهر في الظرف والختم والبطاقة الأولى وصورة الرابط. أي صورة تكفي، والخلفية السادة تُزال وحدها.</p>
          <div className="message__actions">
            <label className="btn btn--xs btn--soft press">
              {busy ? "لحظة…" : version ? "استبدال الشعار" : "رفع شعار"}
              <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden disabled={busy} onChange={(e) => (void upload(e.target.files?.[0]), (e.target.value = ""))} />
            </label>
            {version ? (
              <button type="button" className="btn btn--xs btn--danger-soft press" onClick={reset} disabled={busy}>
                حذف الشعار
              </button>
            ) : null}
          </div>
          {version ? (
            <label className="ivp__check">
              <input type="checkbox" checked={tint} onChange={(e) => setTint(e.target.checked)} /> تلوينه بلون الدعوة بدل ألوانه الأصلية
            </label>
          ) : null}
          {error ? <p className="error-text">{error}</p> : null}
        </div>
      </div>
    </div>
  );
}

/** The link as WhatsApp shows it: the picture, drawn from the logo or uploaded, and the title under it. */
export function ShareField({ version, stamp, title, text, onChange }: { version: string | null; stamp: string; title: string; text: string; onChange: (version: string | null) => void }) {
  const invite = useInvite();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function upload(file: File | undefined) {
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      onChange(await putImage(invite.api("image", { kind: "share" }), { dataUrl: await prepareShare(file) }));
    } catch (failure) {
      setError(imageError(failure));
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    setBusy(true);
    const response = await fetch(invite.api("image", { kind: "share" }), { method: "DELETE" }).catch(() => null);
    if (response?.ok) onChange(null);
    else setError("تعذّر الحذف، حاولوا مرة أخرى.");
    setBusy(false);
  }

  return (
    <div className="field ivp__wide">
      <span className="field__label">كيف يظهر الرابط في واتساب</span>
      <div className="ivp__share">
        {/* eslint-disable-next-line @next/next/no-img-element -- drawn by the Worker for this invitation */}
        <img src={`/invite/${invite.id}/og.png?v=edit-${encodeURIComponent(stamp)}`} alt="صورة الرابط" width={1200} height={630} />
        <strong>{title}</strong>
        <span className="muted small ivp__share-text">{text}</span>
        <span className="muted small" dir="ltr">
          {invite.address}
        </span>
      </div>
      <div className="message__actions">
        <label className="btn btn--xs btn--soft press">
          {busy ? "لحظة…" : "صورة من عندكم بدلاً منها"}
          <input type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={busy} onChange={(e) => (void upload(e.target.files?.[0]), (e.target.value = ""))} />
        </label>
        {version ? (
          <button type="button" className="btn btn--xs btn--ghost press" onClick={reset} disabled={busy}>
            العودة للصورة المرسومة من الشعار
          </button>
        ) : null}
      </div>
      <span className="hint">الصورة تتبع الشعار والألوان بعد الحفظ. واتساب يحتفظ بصورة الرابط الذي أُرسل من قبل، والجديدة تظهر عند إرساله من جديد.</span>
      {error ? <p className="error-text">{error}</p> : null}
    </div>
  );
}

type Song = { version: string; type: string; name: string; size: number };

const SONG_ERRORS: Record<string, string> = {
  bad_type: "الصيغة غير مدعومة. ارفعوا فيديو MP4 أو MOV، أو ملف صوت MP3 أو M4A.",
  too_large: "الملف أكبر من ٦٠ ميغابايت.",
  no_storage: "التخزين غير متاح الآن.",
};

/** The couple's song: a video whose sound alone plays under the invitation, or an audio file. */
export function SongField() {
  const invite = useInvite();
  const list = invite.api("song");
  const [song, setSong] = useState<Song | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void fetch(list, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ song: Song | null }>) : { song: null }))
      .then((b) => setSong(b.song))
      .catch(() => undefined);
  }, [list]);

  async function upload(file: File | undefined) {
    if (!file) return;
    setError("");
    if (file.size > 60 * 1024 * 1024) return setError(SONG_ERRORS.too_large);
    setBusy(true);
    try {
      const response = await fetch(invite.api("song", { name: file.name }), {
        method: "PUT",
        headers: { "Content-Type": file.type || "video/mp4" },
        body: file,
      });
      const body = (await response.json().catch(() => ({}))) as { song?: Song; error?: string };
      if (!response.ok) throw new Error(body.error ?? "failed");
      setSong(body.song ?? null);
    } catch (failure) {
      setError(SONG_ERRORS[(failure as Error).message] ?? `تعذّر رفع الملف (${(failure as Error).message}).`);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm("حذف الأغنية من الدعوة؟")) return;
    setBusy(true);
    const response = await fetch(list, { method: "DELETE" }).catch(() => null);
    if (response?.ok) setSong(null);
    else setError("تعذّر الحذف، حاولوا مرة أخرى.");
    setBusy(false);
  }

  return (
    <div className="field ivp__wide">
      <p className="muted small">
        ارفعوا فيديو الأغنية أو ملفها، فيعمل صوتها وحده في خلفية الدعوة، ومن يريد يطفئه من الزر. المتصفحات تمنع أي صوت قبل لمسة من الضيف، فتبدأ مع أول لمسة أو سحبة، وأبعدها فتح الظرف. حتى ٦٠
        ميغابايت.
      </p>
      {song ? <audio className="ivp__song" src={`/api/invite/song?invite=${invite.id}&v=${song.version}`} controls preload="none" /> : null}
      {song ? (
        <p className="muted small">
          {song.name || "ملف مرفوع"} · {(song.size / 1024 / 1024).toFixed(1)} ميغابايت
        </p>
      ) : null}
      <div className="message__actions">
        <label className="btn btn--xs btn--soft press">
          {busy ? "جارٍ الرفع…" : song ? "استبدال الأغنية" : "رفع أغنية"}
          <input type="file" accept="video/mp4,video/quicktime,video/webm,audio/*" hidden disabled={busy} onChange={(e) => (void upload(e.target.files?.[0]), (e.target.value = ""))} />
        </label>
        {song ? (
          <button type="button" className="btn btn--xs btn--danger-soft press" onClick={remove} disabled={busy}>
            حذف الأغنية
          </button>
        ) : null}
      </div>
      {error ? <p className="error-text">{error}</p> : null}
    </div>
  );
}
