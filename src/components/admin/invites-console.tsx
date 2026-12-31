"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { arabicDigits } from "@/lib/invite";
import { AccountsList, type AccountRow } from "./accounts-list";
import { InvitePanel } from "./invite-panel";
import { InvitesList, type InviteRow } from "./invites-list";

/**
 * The admin over every invitation: all of them, the people they belong to,
 * and the editor of the one picked. At invite.ghawi.app/dashboard and in
 * Admin → Other.
 */
export function InvitesConsole() {
  const router = useRouter();
  const [picked, setPicked] = useState<InviteRow | null>(null);
  const [tab, setTab] = useState<"invites" | "accounts">("invites");
  const [data, setData] = useState<{ invites: InviteRow[]; accounts: AccountRow[] } | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const reload = () => setVersion((v) => v + 1);

  useEffect(() => {
    const controller = new AbortController();
    const get = (url: string) => fetch(url, { signal: controller.signal, cache: "no-store" });
    void (async () => {
      try {
        const [i, a] = await Promise.all([get("/api/admin/invites"), get("/api/admin/invite-accounts")]);
        if (i.status === 401 || a.status === 401) return router.refresh();
        if (!i.ok || !a.ok) throw new Error("load");
        setData({ invites: ((await i.json()) as { invites: InviteRow[] }).invites, accounts: ((await a.json()) as { accounts: AccountRow[] }).accounts });
        setError("");
      } catch {
        if (!controller.signal.aborted) setError("تعذّر تحميل الدعوات. هل طُبّقت ملفات migrations على قاعدة البيانات؟");
      }
    })();
    return () => controller.abort();
  }, [router, version]);

  if (picked) {
    return (
      <InvitePanel
        key={picked.id}
        invite={picked.id}
        label={picked.label}
        onBack={() => {
          setPicked(null);
          reload();
        }}
      />
    );
  }

  const waiting = data?.accounts.filter((a) => !a.hasPassword) ?? [];
  return (
    <section className="ivp" dir="rtl" lang="ar">
      <div className="ivp__head">
        <div>
          <h2>{tab === "invites" ? "الدعوات" : "الحسابات"}</h2>
          <p className="muted">
            {tab === "invites" ? "كل دعوة مستقلة بنصوصها وضيوفها وصورها ورابطها، وأنت تعدّلها كلها." : "كل شخص يدخل باسمه وكلمة سره، ويعدّل دعوته وحدها."}
          </p>
        </div>
        <div className="seg" role="group" aria-label="القسم">
          <button type="button" className="press" aria-pressed={tab === "invites"} onClick={() => setTab("invites")}>
            الدعوات{data ? ` · ${arabicDigits(data.invites.length)}` : ""}
          </button>
          <button type="button" className="press" aria-pressed={tab === "accounts"} onClick={() => setTab("accounts")}>
            الحسابات{data ? ` · ${arabicDigits(data.accounts.length)}` : ""}
          </button>
        </div>
      </div>
      {error ? (
        <p className="login__alert" role="alert">
          {error}
        </p>
      ) : null}
      {tab === "invites" && waiting.length ? (
        <button type="button" className="ivp__todo press" onClick={() => setTab("accounts")}>
          <span>
            <strong>{waiting.map((a) => a.name).join("، ")}</strong> بلا كلمة سر بعد، ولا دخول قبل تحديدها.
          </span>
          <span className="ivp__todo-go">تحديدها</span>
        </button>
      ) : null}
      {!data ? (
        error ? null : (
          <div className="empty">
            <span className="spinner" aria-hidden="true" />
            جارٍ التحميل…
          </div>
        )
      ) : tab === "invites" ? (
        <InvitesList invites={data.invites} accounts={data.accounts} onPick={setPicked} reload={reload} />
      ) : (
        <AccountsList accounts={data.accounts} invites={data.invites} reload={reload} />
      )}
    </section>
  );
}
