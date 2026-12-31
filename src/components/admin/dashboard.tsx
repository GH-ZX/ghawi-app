"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { MoonIcon, SunIcon } from "@/components/icons";
import { Monogram } from "@/components/invite/monogram";
import { INVITE_ROOT } from "@/lib/invite-domains";
import { getEffectiveMode, setMode } from "@/lib/theme-client";
import { InvitePanel } from "./invite-panel";
import { InvitesConsole } from "./invites-console";

/*
 * invite.ghawi.app/dashboard. One sign-in, two rooms: a person sees their own
 * invitation and nothing else; the site's admin sees every invitation and
 * every account.
 */

function DashboardFrame({ who, admin, children }: { who: string; admin?: boolean; children: ReactNode }) {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  async function signOut() {
    setLeaving(true);
    await fetch("/api/invite/session", { method: "DELETE" }).catch(() => undefined);
    router.refresh();
  }
  return (
    <div className="admin" dir="rtl" lang="ar">
      <header className="admin__bar">
        <div className="admin__bar-inner dash__bar">
          <span className="dash__brand">
            <span className="dash__mark" aria-hidden="true">
              <Monogram />
            </span>
            الدعوات
          </span>
          <div className="admin__actions">
            <span className="dash__who">
              <bdi>{who}</bdi>
              {admin ? <span className="badge badge--soft">أدمن</span> : null}
            </span>
            <button
              type="button"
              className="icon-btn press"
              onClick={() => setMode(getEffectiveMode() === "dark" ? "light" : "dark")}
              aria-label="الوضع الفاتح أو الداكن"
            >
              <span className="when-light">
                <MoonIcon />
              </span>
              <span className="when-dark">
                <SunIcon />
              </span>
            </button>
            <button type="button" className="btn btn--xs btn--soft press" onClick={signOut} disabled={leaving}>
              خروج
            </button>
          </div>
        </div>
      </header>
      <main className="admin__main" data-wide>
        {children}
      </main>
    </div>
  );
}

export function AdminDashboard({ username }: { username: string }) {
  return (
    <DashboardFrame who={username} admin>
      <InvitesConsole />
    </DashboardFrame>
  );
}

export function OwnerDashboard({ name, invites }: { name: string; invites: { id: string; label: string }[] }) {
  const [id, setId] = useState(invites[0]?.id ?? "");
  return (
    <DashboardFrame who={name}>
      {invites.length > 1 ? (
        <div className="seg admin__tabs" role="group" aria-label="دعواتكم">
          {invites.map((invite) => (
            <button key={invite.id} type="button" className="press" aria-pressed={invite.id === id} onClick={() => setId(invite.id)}>
              {invite.label}
            </button>
          ))}
        </div>
      ) : null}
      {id ? <InvitePanel key={id} invite={id} ownerName={name} /> : <div className="empty">أهلاً {name}، لا دعوة مرتبطة بحسابكم بعد. راسلوا من أعطاكم الحساب ليربطها.</div>}
    </DashboardFrame>
  );
}

const ERRORS: Record<string, string> = {
  wrong: "اسم المستخدم أو كلمة السر غير صحيحة.",
  locked: "محاولات كثيرة. انتظروا ربع ساعة ثم جرّبوا من جديد.",
};

export function DashboardSignIn() {
  const router = useRouter();
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/invite/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: data.get("username"), password: data.get("password") }),
      });
      if (response.ok) return router.refresh();
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      setError(ERRORS[body.error ?? ""] ?? "تعذّر الدخول الآن، حاولوا بعد قليل.");
    } catch {
      setError("تعذّر الاتصال، حاولوا مرة أخرى.");
    }
    setBusy(false);
  }

  return (
    <main className="login" dir="rtl" lang="ar">
      <span className="login__blob" aria-hidden="true" />
      <div className="card login__card">
        <span className="dash__mark dash__mark--big" aria-hidden="true">
          <Monogram />
        </span>
        <div>
          <h1>لوحة الدعوة</h1>
          <p>ادخلوا لتعديل دعوتكم ومتابعة ضيوفكم.</p>
        </div>
        <form onSubmit={submit} className="form-grid" style={{ gridTemplateColumns: "1fr" }}>
          <label className="field">
            <span className="field__label">اسم المستخدم</span>
            <input className="input" dir="ltr" name="username" required autoFocus autoComplete="username" autoCapitalize="off" spellCheck={false} maxLength={64} />
          </label>
          <div className="field">
            <label className="field__label" htmlFor="dash-password">
              كلمة السر
            </label>
            <span className="dash__password">
              <input id="dash-password" className="input" dir="ltr" name="password" type={shown ? "text" : "password"} required autoComplete="current-password" autoCapitalize="off" spellCheck={false} maxLength={1024} />
              <button type="button" className="btn btn--xs btn--ghost press" onClick={() => setShown((s) => !s)} aria-pressed={shown} aria-label={shown ? "إخفاء كلمة السر" : "إظهار كلمة السر"}>
                {shown ? "إخفاء" : "إظهار"}
              </button>
            </span>
          </div>
          {error ? (
            <p className="login__alert" role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" className="btn btn--block press" disabled={busy}>
            {busy ? "لحظة…" : "دخول"}
          </button>
        </form>
        <p className="dash__forgot">نسيتم كلمة السر؟ اطلبوا واحدة جديدة ممن أعطاكم الحساب.</p>
        <a className="login__back" href={`https://${INVITE_ROOT}`} dir="ltr">
          {INVITE_ROOT}
        </a>
      </div>
    </main>
  );
}
