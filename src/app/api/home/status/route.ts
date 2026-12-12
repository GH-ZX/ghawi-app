import { type AdminEnv, getEnv } from "@/lib/admin-server";
import { HOME_SERVICES } from "@/lib/home-links";
import { checkServices, type StatusReport } from "@/lib/home-status";

/*
 * GET /api/home/status: whether each service on home.ghawi.app is answering.
 * The page is public, so the answer is kept for 30 seconds per isolate: reloading
 * it, or many tabs, never turns into a stream of requests to the services.
 */

export const dynamic = "force-dynamic";

const FRESH_MS = 30_000;
let last: { at: number; report: Promise<StatusReport> } | null = null;

export async function GET() {
  if (!last || Date.now() - last.at > FRESH_MS) {
    const env = ((await getEnv()) ?? {}) as AdminEnv;
    const report = checkServices(HOME_SERVICES, { fetch, db: env.CONTACT_DB ?? null });
    last = { at: Date.now(), report };
    // A failed run is not kept.
    report.catch(() => {
      last = null;
    });
  }
  return Response.json(await last.report, {
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
  });
}
