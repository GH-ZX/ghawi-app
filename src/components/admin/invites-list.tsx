"use client";

import { useState, type FormEvent } from "react";
import { arabicDigits, describeDate } from "@/lib/invite";
import { INVITE_DOMAINS, inviteAddress, inviteUrl, MAIN_INVITE } from "@/lib/invite-domains";
import type { AccountRow } from "./accounts-list";
import { errorText, sendJson } from "./invites-api";

export type InviteRow = {
  id: string;
  label: string;
  /** The account that edits it; null while only the admin does. */
  owner: string | null;
  guests: number;
  replies: number;
  couple: string;
  occasion: string;
  startsAt: string;
  ended: boolean;
};

const url = "/api/admin/invites";

/** Every invitation, each with its address and whose it is. New ones start as a copy of the general one. */
export function InvitesList({
  invites,
  accounts,
  onPick,
  reload,
}: {
  invites: InviteRow[];
  accounts: AccountRow[];
  onPick: (invite: InviteRow) => void;
  reload: () => void;
}) {
  return (
    <>
      <ul className="ivp__invites">
        {invites.map((row) => (
          <InviteCard key={row.id} row={row} accounts={accounts} onPick={() => onPick(row)} reload={reload} />
        ))}
      </ul>
      <NewInvite onMade={reload} />
    </>
  );
}

function InviteCard({ row, accounts, onPick, reload }: { row: InviteRow; accounts: AccountRow[]; onPick: () => void; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const date = describeDate(row.startsAt);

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

  const rename = () => {
    const label = window.prompt("اسم الدعوة في هذه القائمة", row.label)?.trim();
    if (label && label !== row.label) void run(() => sendJson(url, "PATCH", { id: row.id, label }));
  };
  const remove = () => {
    if (window.prompt(`حذف «${row.label}» مع ضيوفها وردودها وصورها نهائياً. للتأكيد اكتب: ${row.id}`)?.trim() !== row.id) return;
    void run(() => sendJson(`${url}?id=${row.id}`, "DELETE"));
  };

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
      </div>

      {row.id === MAIN_INVITE ? null : (
        <label className="ivp__owner">
          <span className="small muted">صاحبها</span>
          <select
            className="select"
            value={row.owner ?? ""}
            disabled={busy}
            onChange={(e) => {
              const owner = e.target.value || null;
              void run(() => sendJson(url, "PATCH", { id: row.id, owner }));
            }}
          >
            <option value="">الأدمن فقط</option>
            {accounts.map((a) => (
              <option key={a.username} value={a.username}>
                {a.name} ({a.username})
              </option>
            ))}
          </select>
        </label>
      )}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="message__actions">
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
      await sendJson(url, "POST", { id, label });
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
