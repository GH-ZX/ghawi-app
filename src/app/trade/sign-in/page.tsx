import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/login-form";
import { ADMIN_COOKIE, type AdminEnv, getEnv, isAuthenticated } from "@/lib/admin-server";

export const dynamic = "force-dynamic";

export default async function TradeSignIn() {
  const env = ((await getEnv()) ?? {}) as AdminEnv;
  if (await isAuthenticated((await cookies()).get(ADMIN_COOKIE)?.value, env)) redirect("/trade");
  const configured = Boolean(env.ADMIN_USERNAME && env.ADMIN_PASSWORD_HASH && env.ADMIN_SESSION_SECRET);
  return <LoginForm locked={!configured} note="GH Trader. Use the ghawi.app admin account." />;
}
