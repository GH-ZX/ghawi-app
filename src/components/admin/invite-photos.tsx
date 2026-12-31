"use client";

import { useEffect, useState, type DragEvent } from "react";
import { arabicDigits, openParties, PHOTO_AUDIENCES, PHOTO_PLACEMENTS, type InviteConfig, type PhotoAudience, type PhotoPlacement } from "@/lib/invite";
import { useInvite } from "./invite-context";
import { PARTY_FALLBACK } from "./invite-settings";

/*
 * The invitation editor → Photos: shown on the invitation, on its thank-you
 * page, or both. Each photo is resized here in the browser — a full size (2000 px
 * long side) and a thumbnail (640 px) — then sent; R2 keeps the files.
 */

type Photo = { id: string; width: number; height: number; caption: string; audience: PhotoAudience; placement: PhotoPlacement; sort: number };

const audienceLabel = (config: InviteConfig, audience: PhotoAudience) =>
  audience === "all" ? "الجميع" : `ضيوف «${config.events[audience].title || PARTY_FALLBACK[audience]}» فقط`;

const PLACEMENT_LABEL: Record<PhotoPlacement, string> = {
  both: "الدعوة وصفحة الشكر",
  invite: "صفحة الدعوة فقط",
  ended: "صفحة الشكر بعد الحفل فقط",
};

const ERRORS: Record<string, string> = {
  no_bucket: "مخزن الصور غير متاح الآن.",
  too_large: "الصورة كبيرة جداً حتى بعد التصغير.",
  too_many: "وصلت الدعوة إلى ٣٠٠ صورة، احذف بعضها أولاً.",
  decode: "تعذّرت قراءة الصورة (صيغة غير مدعومة في هذا المتصفح، مثل HEIC).",
};

type Resized = { blob: Blob; width: number; height: number };

async function resize(file: File, longSide: number, quality: number): Promise<Resized> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("decode");
  }
  const scale = Math.min(1, longSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("decode");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const encode = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  // WebP where the browser can write it, JPEG otherwise (older Safari).
  let blob = await encode("image/webp");
  if (!blob || blob.type !== "image/webp") blob = await encode("image/jpeg");
  if (!blob) throw new Error("decode");
  return { blob, width, height };
}

/** "صورة واحدة", "صورتان", "٣ صور", "١٢ صورة". */
function photoCount(n: number): string {
  if (n === 1) return "صورة واحدة";
  if (n === 2) return "صورتان";
  return `${arabicDigits(n)} ${n >= 3 && n <= 10 ? "صور" : "صورة"}`;
}

const thumbUrl = (id: string) => `/api/invite/photo/${id}?s=thumb`;

export function PhotosPanel({ config }: { config: InviteConfig }) {
  const invite = useInvite();
  const list = invite.api("photos");
  // With one place, "who may see it" has one answer; a photo limited before keeps its choice.
  const audiences = openParties(config).length > 1 ? PHOTO_AUDIENCES : PHOTO_AUDIENCES.slice(0, 1);
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [audience, setAudience] = useState<PhotoAudience>("all");
  const [placement, setPlacement] = useState<PhotoPlacement>("both");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [loadError, setLoadError] = useState("");
  const [version, setVersion] = useState(0);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(list, { signal: controller.signal, cache: "no-store" });
        const body = (await response.json()) as { photos?: Photo[]; error?: string };
        if (!response.ok) throw new Error(body.error ?? "load");
        setPhotos(body.photos ?? []);
        setLoadError("");
      } catch (failure) {
        if (!controller.signal.aborted) setLoadError(ERRORS[(failure as Error).message] ?? "تعذّر تحميل الصور.");
      }
    })();
    return () => controller.abort();
  }, [version, list]);

  async function upload(files: File[]) {
    const images = files.filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    if (!images.length) return;
    setErrors([]);
    setProgress({ done: 0, total: images.length });
    const failed: string[] = [];
    for (const [i, file] of images.entries()) {
      try {
        const full = await resize(file, 2000, 0.85);
        const thumb = await resize(file, 640, 0.78);
        const form = new FormData();
        form.set("full", full.blob, "full");
        form.set("thumb", thumb.blob, "thumb");
        form.set("width", String(full.width));
        form.set("height", String(full.height));
        form.set("audience", audience);
        form.set("placement", placement);
        const response = await fetch(list, { method: "POST", body: form });
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        if (!response.ok) throw new Error(body.error ?? "failed");
      } catch (failure) {
        failed.push(`${file.name}: ${ERRORS[(failure as Error).message] ?? "تعذّر الرفع"}`);
      }
      setProgress({ done: i + 1, total: images.length });
    }
    setErrors(failed);
    setProgress(null);
    setVersion((v) => v + 1);
  }

  async function patch(body: object) {
    await fetch(list, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  }

  function update(id: string, change: Partial<Photo>) {
    setPhotos((list) => list?.map((p) => (p.id === id ? { ...p, ...change } : p)) ?? null);
  }

  async function move(index: number, step: number) {
    if (!photos) return;
    const next = [...photos];
    const target = index + step;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setPhotos(next);
    await patch({ order: next.map((p) => p.id) });
  }

  async function remove(photo: Photo) {
    if (!window.confirm("حذف هذه الصورة نهائياً؟")) return;
    setPhotos((list) => list?.filter((p) => p.id !== photo.id) ?? null);
    await fetch(invite.api("photos", { id: photo.id }), { method: "DELETE" });
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    void upload([...event.dataTransfer.files]);
  }

  const busy = progress !== null;

  return (
    <div className="ivp__photos">
      <div className="card card--pad ivp__upload" data-drag={dragging || undefined} onDragOver={(e) => (e.preventDefault(), setDragging(true))} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
        <div>
          <strong>الصور</strong>
          <p className="muted small">
            اختر أين تظهر كل صورة — في صفحة الدعوة، أو في صفحة الشكر بعد الحفل{config.galleryEnabled ? "" : " (مُطفأة الآن من الإعدادات)"}، أو في
            كلتيهما — ولمن تظهر: صور أحد المكانين لا تراها إلا روابط المدعوين إليه. قسم الصور في الدعوة لا يظهر ما دام فارغاً.
          </p>
        </div>
        <div className="ivp__upload-row">
          <label className="field">
            <span className="field__label">تظهر لـ</span>
            <select className="select" value={audience} onChange={(e) => setAudience(e.target.value as PhotoAudience)} disabled={busy}>
              {audiences.map((a) => (
                <option key={a} value={a}>
                  {audienceLabel(config, a)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">تظهر في</span>
            <select className="select" value={placement} onChange={(e) => setPlacement(e.target.value as PhotoPlacement)} disabled={busy}>
              {PHOTO_PLACEMENTS.map((p) => (
                <option key={p} value={p}>
                  {PLACEMENT_LABEL[p]}
                </option>
              ))}
            </select>
          </label>
          <label className="btn btn--sm press ivp__pick">
            {busy ? `جارٍ الرفع ${arabicDigits(progress.done)} من ${arabicDigits(progress.total)}…` : "+ اختيار صور"}
            <input type="file" accept="image/*" multiple hidden disabled={busy} onChange={(e) => (void upload([...(e.target.files ?? [])]), (e.target.value = ""))} />
          </label>
        </div>
        <span className="hint">أو اسحب الصور وأفلتها هنا. تُصغَّر تلقائياً قبل الرفع.</span>
        {errors.length ? (
          <ul className="error-text ivp__errors">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        ) : null}
      </div>

      {loadError ? (
        <p className="login__alert" role="alert">
          {loadError}
        </p>
      ) : photos === null ? (
        <div className="empty">
          <span className="spinner" aria-hidden="true" />
          جارٍ التحميل…
        </div>
      ) : photos.length === 0 ? (
        <div className="empty">لا صور بعد.</div>
      ) : (
        <>
          <p className="muted small">
            {photoCount(photos.length)} · <a href={`${invite.path()}?preview=1&ended=1`} target="_blank" rel="noopener noreferrer">معاينة المعرض</a> (الرابط العام يعرض صور «الجميع» فقط) · <a href={`${invite.path()}?preview=1`} target="_blank" rel="noopener noreferrer">معاينة الدعوة</a>
          </p>
          <ul className="ivp__photo-grid">
            {photos.map((photo, i) => (
              <li key={photo.id} className="ivp__photo">
                {/* eslint-disable-next-line @next/next/no-img-element -- R2 thumbnail */}
                <img src={thumbUrl(photo.id)} alt="" loading="lazy" style={{ aspectRatio: `${photo.width} / ${photo.height}` }} />
                <input
                  className="input"
                  value={photo.caption}
                  placeholder="تعليق (اختياري)"
                  maxLength={200}
                  onChange={(e) => update(photo.id, { caption: e.target.value })}
                  onBlur={(e) => patch({ id: photo.id, caption: e.target.value })}
                />
                <select
                  className="select"
                  value={photo.audience}
                  onChange={(e) => {
                    const value = e.target.value as PhotoAudience;
                    update(photo.id, { audience: value });
                    void patch({ id: photo.id, audience: value });
                  }}
                  aria-label="تظهر لـ"
                >
                  {PHOTO_AUDIENCES.filter((a) => audiences.includes(a) || a === photo.audience).map((a) => (
                    <option key={a} value={a}>
                      {audienceLabel(config, a)}
                    </option>
                  ))}
                </select>
                <select
                  className="select"
                  value={photo.placement}
                  onChange={(e) => {
                    const value = e.target.value as PhotoPlacement;
                    update(photo.id, { placement: value });
                    void patch({ id: photo.id, placement: value });
                  }}
                  aria-label="تظهر في"
                >
                  {PHOTO_PLACEMENTS.map((p) => (
                    <option key={p} value={p}>
                      {PLACEMENT_LABEL[p]}
                    </option>
                  ))}
                </select>
                <div className="ivp__photo-actions">
                  <button type="button" className="btn btn--xs btn--soft press" onClick={() => move(i, -1)} disabled={i === 0} aria-label="تقديم">
                    →
                  </button>
                  <button type="button" className="btn btn--xs btn--soft press" onClick={() => move(i, 1)} disabled={i === photos.length - 1} aria-label="تأخير">
                    ←
                  </button>
                  <button type="button" className="btn btn--xs btn--danger-soft press" onClick={() => remove(photo)}>
                    حذف
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
