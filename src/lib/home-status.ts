/*
 * home.ghawi.app's status dots: is each ghawi service answering right now?
 *
 * A service this Worker serves ("self") is up if the page loaded at all, so only
 * its database is asked. Any other service is fetched: an answer below 500 (a
 * page, a redirect to sign-in, even a 404) means it is running; a 5xx (530 is
 * Cloudflare's "tunnel down"), a timeout or a network error means it is not.
 */

import type { HomeService } from "@/lib/home-links";

export type ServiceStatus =
  | { state: "up"; ms?: number; code?: number }
  | { state: "down"; reason: "timeout" | "unreachable" | "database" | "error"; code?: number; ms?: number };

export type StatusReport = { checkedAt: string; services: Record<string, ServiceStatus> };

type Deps = {
  fetch: typeof fetch;
  /** The Worker's database, or null outside the Cloudflare adapter. */
  db: D1Database | null;
  timeoutMs?: number;
  now?: () => number;
};

export const STATUS_USER_AGENT = "ghawi-home-status/1 (+https://home.ghawi.app)";

async function checkUrl(url: string, deps: Deps): Promise<ServiceStatus> {
  const now = deps.now ?? Date.now;
  const started = now();
  try {
    const response = await deps.fetch(url, {
      method: "GET",
      redirect: "manual",
      headers: { "User-Agent": STATUS_USER_AGENT, Accept: "text/html" },
      signal: AbortSignal.timeout(deps.timeoutMs ?? 5000),
    });
    // Only the status line matters; don't download the page.
    await response.body?.cancel().catch(() => {});
    const ms = Math.max(0, Math.round(now() - started));
    return response.status < 500
      ? { state: "up", code: response.status, ms }
      : { state: "down", reason: "error", code: response.status, ms };
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return { state: "down", reason: timedOut ? "timeout" : "unreachable" };
  }
}

async function checkSelf(deps: Deps): Promise<ServiceStatus> {
  // `next dev` has no database binding; the page answering is all there is to know.
  if (!deps.db) return { state: "up" };
  const now = deps.now ?? Date.now;
  const started = now();
  try {
    await deps.db.prepare("SELECT 1").first();
    return { state: "up", ms: Math.max(0, Math.round(now() - started)) };
  } catch {
    return { state: "down", reason: "database" };
  }
}

/** Checks every service at once; one slow service never holds up the others past its timeout. */
export async function checkServices(services: HomeService[], deps: Deps): Promise<StatusReport> {
  let self: Promise<ServiceStatus> | null = null;
  const entries = await Promise.all(
    services.map(async (service) => {
      // The database is asked once, however many services this Worker serves.
      const status = service.check === "self" ? await (self ??= checkSelf(deps)) : await checkUrl(service.check, deps);
      return [service.name, status] as const;
    }),
  );
  return { checkedAt: new Date((deps.now ?? Date.now)()).toISOString(), services: Object.fromEntries(entries) };
}
