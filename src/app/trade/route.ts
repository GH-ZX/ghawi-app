import { cookies } from "next/headers";
import { ADMIN_COOKIE, type AdminEnv, getEnv, isAuthenticated } from "@/lib/admin-server";
import { tradeHtml } from "@/lib/trade";

export const dynamic = "force-dynamic";

/** trade.ghawi.app: the app for the signed-in owner, the sign-in page for anyone else. */
export async function GET() {
  const env = ((await getEnv()) ?? {}) as AdminEnv;
  if (!(await isAuthenticated((await cookies()).get(ADMIN_COOKIE)?.value, env))) {
    return new Response(null, { status: 307, headers: { Location: "/trade/sign-in", "Cache-Control": "no-store" } });
  }
  return new Response(tradeHtml(), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Content-Security-Policy":
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://data-api.binance.vision wss://data-stream.binance.vision; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    },
  });
}
