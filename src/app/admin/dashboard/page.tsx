import type { Metadata } from "next";
import { cookies } from "next/headers";
import { AdminDashboard, DashboardSignIn, OwnerDashboard } from "@/components/admin/dashboard";
import { ADMIN_COOKIE, type AdminEnv, getEnv, isAuthenticated } from "@/lib/admin-server";
import { currentAccount } from "@/lib/invite-accounts";
import { inviteFontVariables } from "@/lib/invite-fonts";
import "@/styles/admin-invite.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "لوحة الدعوة", robots: { index: false, follow: false } };

/** invite.ghawi.app/dashboard (rewritten here by next.config.ts). */
export default async function DashboardPage() {
  const env = ((await getEnv()) ?? {}) as AdminEnv;
  const db = env.CONTACT_DB;
  if (await isAuthenticated((await cookies()).get(ADMIN_COOKIE)?.value, env)) {
    return (
      <div className={inviteFontVariables}>
        <AdminDashboard username={env.ADMIN_USERNAME ?? "admin"} />
      </div>
    );
  }
  const account = db ? await currentAccount(db) : null;
  if (!db || !account) return <DashboardSignIn />;
  const invites = await db
    .prepare(`SELECT id, label FROM invites WHERE owner = ?1 ORDER BY created_at DESC, id`)
    .bind(account.username)
    .all<{ id: string; label: string }>();
  return (
    <div className={inviteFontVariables}>
      <OwnerDashboard name={account.name} invites={invites.results ?? []} />
    </div>
  );
}
