"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { arabicDigits, describeDate } from "@/lib/invite";
import { INVITE_DOMAINS, inviteAddress, inviteUrl, MAIN_INVITE } from "@/lib/invite-domains";

export type InviteRow = {
  id: string;
  label: string;
  hasCode: boolean;
  guests: number;
  replies: number;
  couple: string;
  occasion: string;
  startsAt: string;
  ended: boolean;
};

const ERRORS: Record<string, string> = {
  bad_id: "العنوان: أحرف لاتينية صغيرة وأرقام وشرطة فقط، مثل lina-omar.",
  need_label: "اكتب اسماً للدعوة.",
  taken: "هذا العنوان مستخدم لدعوة أخرى.",
};
const errorText = (failure: unknown) => ERRORS[(failure as Error).message] ?? "لم يتم الحفظ، حاول مرة أخرى.";

const url = "/api/admin/invites";

async function send<T>(method: string, body?: object, query = ""): Promise<T> {
  const response = await fetch(url + query, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const answer = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(answer.error ?? "failed");
  return answer;
}

/**
 * Every invitation, each with its address, and what only the site's admin
 * does: start a new one from the general invitation, and give its owner a
 * code to edit it with.
 */
export function InvitesList({ onPick }: { onPick: (invite: InviteRow) => void }) {
  const router = useRouter();
  const [invites, setInvites] = useState<InviteRow[] | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const reload = () => setVersion((v) => v + 1);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
        if (response.status === 401) return router.refresh();
        if (!response.ok) throw new Error("load");
        setInvites(((await response.json()) as { invites: InviteRow[] }).invites);
        setError("");
      } catch {
        if (!controller.signal.aborted) setError("تعذّر تحميل الدعوات. هل طُبّقت ملفات migrations على قاعدة البيانات؟");
      }
    })();
    return () => controller.abort();
  }, [router, version]);

  return (
    <section className="ivp" dir="rtl" lang="ar">
      <div className="ivp__head">
        <div>
          <h2>الدعوات</h2>
          <p className="muted">كل دعوة مستقلة بنصوصها وضيوفها وصورها ورابطها. الجديدة تبدأ نسخة عن الدعوة العامة.</p>
        </div>
      </div>
      {error ? (
        <p className="login__alert" role="alert">
          {error}
        </p>
      ) : null}
      {!invites ? (
        error ? null : (
          <div className="empty">
            <span className="spinner" aria-hidden="true" />
            جارٍ التحميل…
          </div>
        )
      ) : (
        <ul className="ivp__invites">
          {invites.map((row) => (
            <InviteCard key={row.id} row={row} onPick={() => onPick(row)} reload={reload} />
          ))}
        </ul>
      )}
      <NewInvite onMade={reload} />
    </section>
  );
}

function InviteCard({ row, onPick, reload }: { row: InviteRow; onPick: () => void; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** The code just made: shown now or never. */
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const date = describeDate(row.startsAt);
  const editUrl = `${inviteUrl(row.id)}/edit`;
  const message = `رابط دعوتكم: ${inviteUrl(row.id)}\nللتعديل عليها: ${editUrl}\nرمز التعديل: ${code}`;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
      reload();
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  const makeCode = () => {
    if (row.hasCode && !window.confirm("عمل رمز جديد؟ الرمز الحالي يتوقف فوراً.")) return;
    void run(async () => setCode((await send<{ code: string }>("PATCH", { id: row.id, code: "new" })).code));
  };
  const stopCode = () => {
    if (!window.confirm("إيقاف رمز التعديل؟ من يستخدمه يخرج فوراً.")) return;
    void run(async () => {
      await send("PATCH", { id: row.id, code: "off" });
      setCode("");
    });
  };
  const rename = () => {
    const label = window.prompt("اسم الدعوة في هذه القائمة", row.label)?.trim();
    if (label && label !== row.label) void run(async () => void (await send("PATCH", { id: row.id, label })));
  };
  const remove = () => {
    if (window.prompt(`حذف «${row.label}» مع ضيوفها وردودها وصورها نهائياً. للتأكيد اكتب: ${row.id}`)?.trim() !== row.id) return;
    void run(async () => void (await send("DELETE", undefined, `?id=${row.id}`)));
  };

  async function copy() {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      window.prompt("انسخ الرسالة", message);
    }
  }

  return (
    <li className="card card--pad ivp__invite">
      <div className="ivp__invite-top">
        <div>
          <h3>{row.label}</h3>
          <a className="small" href={inviteUrl(row.id)} target="_blank" rel="noopener noreferrer" dir="ltr">
            {inviteAddress(row.id)}
          </a>
        </div>
        <button type="button" className="btn btn--sm press" onClick={onPick}>
          تعديل
        </button>
      </div>
      <p className="muted small">
        {row.occasion} · {row.couple}
        {date ? ` · ${date.day} ${date.month} ${date.year}` : ""}
      </p>
      <div className="message__tags">
        {row.id === MAIN_INVITE ? <span className="badge badge--soft">النموذج العام</span> : null}
        <span className={`badge ${row.ended ? "" : "badge--good"}`}>{row.ended ? "منتهية" : "مفعّلة"}</span>
        <span className="badge badge--soft">الضيوف {arabicDigits(row.guests)}</span>
        <span className="badge badge--soft">الردود {arabicDigits(row.replies)}</span>
        {row.hasCode ? <span className="badge badge--soft">لها رمز تعديل</span> : null}
      </div>

      {code ? (
        <div className="ivp__code" role="status">
          <span className="small">رمز التعديل، يظهر الآن فقط. من يحمله يعدّل هذه الدعوة وحدها:</span>
          <strong dir="ltr">{code}</strong>
          <div className="message__actions">
            <button type="button" className="btn btn--xs btn--soft press" onClick={copy}>
              {copied ? "نُسخ ✓" : "نسخ الرابط والرمز"}
            </button>
            <a className="btn btn--xs press ivp__wa" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
              إرسال واتساب
            </a>
          </div>
        </div>
      ) : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="message__actions">
        <button type="button" className="btn btn--xs btn--soft press" onClick={makeCode} disabled={busy}>
          {row.hasCode ? "رمز تعديل جديد" : "رمز تعديل لصاحبها"}
        </button>
        {row.hasCode ? (
          <button type="button" className="btn btn--xs btn--ghost press" onClick={stopCode} disabled={busy}>
            إيقاف الرمز
          </button>
        ) : null}
        <button type="button" className="btn btn--xs btn--ghost press" onClick={rename} disabled={busy}>
          تغيير الاسم
        </button>
        {row.id in INVITE_DOMAINS ? null : (
          <button type="button" className="btn btn--xs btn--danger-soft press" onClick={remove} disabled={busy}>
            حذف
          </button>
        )}
      </div>
    </li>
  );
}

function NewInvite({ onMade }: { onMade: () => void }) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [id, setId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function make(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await send("POST", { id, label });
      setOpen(false);
      setLabel("");
      setId("");
      onMade();
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <div>
        <button type="button" className="btn btn--sm btn--soft press" onClick={() => setOpen(true)}>
          + دعوة جديدة
        </button>
      </div>
    );
  }
  return (
    <form className="card card--pad ivp__editor" onSubmit={make}>
      <h3>دعوة جديدة</h3>
      <div className="ivp__grid">
        <label className="field">
          <span className="field__label">اسمها في هذه القائمة</span>
          <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="لينا وعمر" required maxLength={60} autoFocus />
        </label>
        <label className="field">
          <span className="field__label">عنوانها</span>
          <input
            className="input"
            dir="ltr"
            value={id}
            onChange={(e) => setId(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
            placeholder="lina-omar"
            required
            maxLength={30}
            spellCheck={false}
            autoCapitalize="off"
          />
          <span className="hint" dir="ltr">
            {inviteAddress(id || "lina-omar")}
          </span>
        </label>
      </div>
      {error ? <p className="error-text">{error}</p> : null}
      <div className="message__actions">
        <button type="submit" className="btn btn--sm press" disabled={busy}>
          {busy ? "لحظة…" : "إنشاء"}
        </button>
        <button type="button" className="btn btn--sm btn--ghost press" onClick={() => setOpen(false)}>
          إلغاء
        </button>
      </div>
    </form>
  );
}
