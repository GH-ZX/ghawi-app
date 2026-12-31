"use client";

import { useState, type FormEvent } from "react";
import { DASHBOARD_ADDRESS, DASHBOARD_URL, inviteAddress, inviteUrl, MAIN_INVITE } from "@/lib/invite-domains";
import { errorText, sendJson } from "./invites-api";
import type { InviteRow } from "./invites-list";

export type AccountRow = {
  username: string;
  name: string;
  hasPassword: boolean;
  active: boolean;
  lastSeen: string | null;
  invites: string[];
};

const url = "/api/admin/invite-accounts";
const when = new Intl.DateTimeFormat("ar-SY", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });

/** 32 characters nobody mixes up (no 0/o, 1/l), so 256 divides evenly: twelve of them are 60 bits. */
const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
function suggestPassword(): string {
  const chars = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => ALPHABET[b % ALPHABET.length]).join("");
  return chars.replace(/(.{4})(?=.)/g, "$1-");
}

/** What was just set, to hand over. It is only here, on this page, until it is closed. */
type Handover = { username: string; name: string; password: string; invite: string | null };

/** The people who edit their own invitation: add one, set a password, pause or delete an account. */
export function AccountsList({ accounts, invites, reload }: { accounts: AccountRow[]; invites: InviteRow[]; reload: () => void }) {
  const [adding, setAdding] = useState(false);
  const [handover, setHandover] = useState<Handover | null>(null);
  return (
    <>
      {handover ? <HandoverCard key={handover.password} {...handover} onClose={() => setHandover(null)} /> : null}
      {adding ? (
        <NewAccount
          invites={invites.filter((i) => !i.owner && i.id !== MAIN_INVITE)}
          onClose={() => setAdding(false)}
          onMade={(made) => {
            setAdding(false);
            setHandover(made);
            reload();
          }}
        />
      ) : (
        <div>
          <button type="button" className="btn btn--sm press" onClick={() => setAdding(true)}>
            + حساب جديد
          </button>
        </div>
      )}
      {accounts.length === 0 ? (
        <div className="empty">لا حسابات بعد. لكل حساب اسم مستخدم وكلمة سر، ويعدّل صاحبه دعوته وحدها.</div>
      ) : (
        <ul className="ivp__invites">
          {accounts.map((row) => (
            <AccountCard key={row.username} row={row} onPassword={setHandover} reload={reload} />
          ))}
        </ul>
      )}
    </>
  );
}

function AccountCard({ row, onPassword, reload }: { row: AccountRow; onPassword: (set: Handover) => void; reload: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [changing, setChanging] = useState(false);
  const [password, setPassword] = useState("");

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

  const savePassword = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await sendJson(url, "PATCH", { username: row.username, password });
      setChanging(false);
      setPassword("");
      onPassword({ username: row.username, name: row.name, password, invite: row.invites[0] ?? null });
    });
  };
  const pause = () => {
    if (row.active && !window.confirm(`إيقاف حساب ${row.name}؟ يخرج فوراً ولا يستطيع الدخول حتى تفعّله. دعوته تبقى كما هي.`)) return;
    void run(() => sendJson(url, "PATCH", { username: row.username, active: !row.active }));
  };
  const rename = () => {
    const name = window.prompt("اسم صاحب الحساب", row.name)?.trim();
    if (name && name !== row.name) void run(() => sendJson(url, "PATCH", { username: row.username, name }));
  };
  const remove = () => {
    if (!window.confirm(`حذف حساب ${row.name}؟ دعوته تبقى عندك وتعدّلها أنت.`)) return;
    void run(() => sendJson(`${url}?username=${row.username}`, "DELETE"));
  };

  return (
    <li className="card card--pad ivp__invite">
      <div className="ivp__invite-top">
        <div>
          <h3>{row.name}</h3>
          <span className="small muted" dir="ltr">
            {row.username}
          </span>
        </div>
        {!row.hasPassword ? (
          <span className="badge badge--warn">بلا كلمة سر</span>
        ) : row.active ? (
          <span className="badge badge--good">فعّال</span>
        ) : (
          <span className="badge">موقوف</span>
        )}
      </div>
      <p className="muted small">
        {row.invites.length ? (
          row.invites.map((id, i) => (
            <span key={id}>
              {i ? " · " : ""}
              <a href={inviteUrl(id)} target="_blank" rel="noopener noreferrer" dir="ltr">
                {inviteAddress(id)}
              </a>
            </span>
          ))
        ) : (
          <>بلا دعوة. اختره صاحباً لدعوة من قسم «الدعوات».</>
        )}
      </p>
      <p className="muted small">{row.lastSeen ? `آخر دخول ${when.format(new Date(row.lastSeen))}` : row.hasPassword ? "لم يدخل بعد" : "لا يستطيع الدخول قبل أن تحدد له كلمة سر."}</p>

      {changing ? (
        <form className="ivp__code" onSubmit={savePassword}>
          <PasswordField label={row.hasPassword ? "كلمة السر الجديدة" : "كلمة السر"} value={password} onChange={setPassword} />
          {row.hasPassword ? <span className="small muted">الكلمة الحالية تتوقف فوراً، ويخرج من كل أجهزته.</span> : null}
          <div className="message__actions">
            <button type="submit" className="btn btn--xs press" disabled={busy}>
              {busy ? "لحظة…" : "حفظ كلمة السر"}
            </button>
            <button type="button" className="btn btn--xs btn--ghost press" onClick={() => setChanging(false)}>
              إلغاء
            </button>
          </div>
        </form>
      ) : null}
      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}

      <div className="message__actions">
        {changing ? null : (
          <button type="button" className={`btn btn--xs press ${row.hasPassword ? "btn--soft" : ""}`} onClick={() => setChanging(true)} disabled={busy}>
            {row.hasPassword ? "تغيير كلمة السر" : "تحديد كلمة السر"}
          </button>
        )}
        <button type="button" className="btn btn--xs btn--ghost press" onClick={rename} disabled={busy}>
          تغيير الاسم
        </button>
        {row.hasPassword ? (
          <button type="button" className="btn btn--xs btn--ghost press" onClick={pause} disabled={busy}>
            {row.active ? "إيقاف" : "تفعيل"}
          </button>
        ) : null}
        <button type="button" className="btn btn--xs btn--danger-soft press" onClick={remove} disabled={busy}>
          حذف
        </button>
      </div>
    </li>
  );
}

/** Shown in the clear: the admin is choosing it for somebody else and has to pass it on. */
function PasswordField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="field">
      <label className="field">
        <span className="field__label">{label}</span>
        <input
          className="input"
          dir="ltr"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required
          minLength={8}
          maxLength={200}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="٨ أحرف أو أكثر"
        />
      </label>
      <div className="ivp__chips">
        <button type="button" className="ivp__chip" onClick={() => onChange(suggestPassword())}>
          اقتراح كلمة قوية
        </button>
      </div>
    </div>
  );
}

function HandoverCard({ username, name, password, invite, onClose }: Handover & { onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const message = [
    `أهلاً ${name}، هذه لوحة دعوتكم:`,
    DASHBOARD_URL,
    `اسم المستخدم: ${username}`,
    `كلمة السر: ${password}`,
    ...(invite ? ["", `ورابط الدعوة للضيوف: ${inviteUrl(invite)}`] : []),
  ].join("\n");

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
    <div className="card card--pad ivp__handover" role="status">
      <h3>حساب {name} جاهز</h3>
      <p className="muted small">أرسل له هذه البيانات الآن. كلمة السر لا تظهر مرة أخرى، ويمكنك تغييرها متى شئت.</p>
      <dl>
        <dt>اللوحة</dt>
        <dd dir="ltr">{DASHBOARD_ADDRESS}</dd>
        <dt>اسم المستخدم</dt>
        <dd dir="ltr">{username}</dd>
        <dt>كلمة السر</dt>
        <dd dir="ltr">{password}</dd>
      </dl>
      <div className="message__actions">
        <button type="button" className="btn btn--sm btn--soft press" onClick={copy}>
          {copied ? "نُسخ ✓" : "نسخ الرسالة"}
        </button>
        <a className="btn btn--sm press ivp__wa" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
          إرسال واتساب
        </a>
        <button type="button" className="btn btn--sm btn--ghost press" onClick={onClose}>
          تم
        </button>
      </div>
    </div>
  );
}

function NewAccount({ invites, onClose, onMade }: { invites: InviteRow[]; onClose: () => void; onMade: (made: Handover) => void }) {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [invite, setInvite] = useState("new");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function make(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await sendJson(url, "POST", { username, name, password, invite });
      onMade({ username, name, password, invite: invite === "new" ? username : invite || null });
    } catch (failure) {
      setError(errorText(failure));
      setBusy(false);
    }
  }

  return (
    <form className="card card--pad ivp__editor" onSubmit={make}>
      <h3>حساب جديد</h3>
      <div className="ivp__grid">
        <label className="field">
          <span className="field__label">اسم الشخص</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="لينا" required maxLength={60} autoFocus />
        </label>
        <label className="field">
          <span className="field__label">اسم المستخدم</span>
          <input
            className="input"
            dir="ltr"
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
            placeholder="lina"
            required
            minLength={3}
            maxLength={30}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
        </label>
        <PasswordField label="كلمة السر" value={password} onChange={setPassword} />
        <label className="field">
          <span className="field__label">دعوته</span>
          <select className="select" value={invite} onChange={(e) => setInvite(e.target.value)}>
            <option value="new">دعوة جديدة، نسخة عن العامة</option>
            {invites.map((i) => (
              <option key={i.id} value={i.id}>
                {i.label}
              </option>
            ))}
            <option value="">بلا دعوة الآن</option>
          </select>
          {invite === "new" ? (
            <span className="hint" dir="ltr">
              {inviteAddress(username || "lina")}
            </span>
          ) : null}
        </label>
      </div>
      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}
      <div className="message__actions">
        <button type="submit" className="btn btn--sm press" disabled={busy}>
          {busy ? "لحظة…" : "إنشاء الحساب"}
        </button>
        <button type="button" className="btn btn--sm btn--ghost press" onClick={onClose}>
          إلغاء
        </button>
      </div>
    </form>
  );
}
