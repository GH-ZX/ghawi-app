"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { inviteAddress } from "@/lib/invite-domains";
import { InvitePanel } from "./invite-panel";

/** <an invitation's address>/edit, once signed in: the editor of that invitation and nothing else. */
export function InviteStudio({ invite, owner }: { invite: string; owner: boolean }) {
  const router = useRouter();
  async function signOut() {
    await fetch("/api/invite/owner", { method: "DELETE" }).catch(() => undefined);
    router.refresh();
  }
  return (
    <main className="admin__main" data-wide>
      <InvitePanel invite={invite} onSignOut={owner ? signOut : undefined} />
    </main>
  );
}

const ERRORS: Record<string, string> = {
  wrong_code: "الرمز غير صحيح. انسخوه كما وصلكم.",
  locked: "محاولات كثيرة. انتظروا ربع ساعة ثم جرّبوا من جديد.",
};

/** The owner's way in: one code, sent to them by the site's admin. */
export function InviteCodeForm({ invite }: { invite: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/invite/owner", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ invite, code }) });
      if (response.ok) return router.refresh();
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      setError(ERRORS[body.error ?? ""] ?? "تعذّر الدخول الآن، حاولوا بعد قليل.");
    } catch {
      setError("تعذّر الاتصال، حاولوا مرة أخرى.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login" dir="rtl" lang="ar">
      <span className="login__blob" aria-hidden="true" />
      <div className="card login__card">
        <div>
          <h1>تعديل الدعوة</h1>
          <p dir="ltr">{inviteAddress(invite)}</p>
        </div>
        <form onSubmit={submit} className="form-grid" style={{ gridTemplateColumns: "1fr" }}>
          <label className="field">
            <span className="field__label">رمز التعديل</span>
            <input
              className="input"
              dir="ltr"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="xxxx-xxxx-xxxx"
              required
              autoFocus
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              maxLength={64}
            />
          </label>
          {error ? (
            <p className="login__alert" role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" className="btn btn--block press" disabled={busy}>
            {busy ? "لحظة…" : "دخول"}
          </button>
        </form>
      </div>
    </main>
  );
}
