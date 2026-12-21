import { describe, expect, it, vi } from "vitest";
import type { HomeService } from "../src/lib/home-links";
import { checkServices, STATUS_USER_AGENT } from "../src/lib/home-status";
import { createTestD1 } from "./helpers/d1";

const service = (name: string, check: string): HomeService => ({ name, about: "", icon: "globe", tone: "plain", href: "https://example.com", check });

const answer = (status: number) => new Response(status >= 300 && status < 400 ? null : "page", { status });

describe("home.ghawi.app status", () => {
  it("counts any answer below 500 as up, a 5xx as down", async () => {
    const codes: Record<string, number> = { "https://a.test": 200, "https://b.test": 302, "https://c.test": 404, "https://d.test": 530 };
    const fetch = vi.fn(async (url: string | URL | Request) => answer(codes[String(url)]));
    const report = await checkServices(
      Object.keys(codes).map((url, i) => service(`s${i}`, url)),
      { fetch: fetch as typeof globalThis.fetch, db: null },
    );
    expect(report.services.s0).toMatchObject({ state: "up", code: 200 });
    expect(report.services.s1).toMatchObject({ state: "up", code: 302 });
    expect(report.services.s2).toMatchObject({ state: "up", code: 404 });
    expect(report.services.s3).toMatchObject({ state: "down", reason: "error", code: 530 });
  });

  it("asks without following redirects, and says who is asking", async () => {
    const fetch = vi.fn(async () => answer(200));
    await checkServices([service("a", "https://a.test")], { fetch: fetch as typeof globalThis.fetch, db: null });
    const init = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.redirect).toBe("manual");
    expect((init.headers as Record<string, string>)["User-Agent"]).toBe(STATUS_USER_AGENT);
  });

  it("reports a network failure as unreachable and a slow service as a timeout", async () => {
    const fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url) === "https://gone.test") throw new TypeError("fetch failed");
      return new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason)));
    });
    const report = await checkServices([service("gone", "https://gone.test"), service("slow", "https://slow.test")], {
      fetch: fetch as typeof globalThis.fetch,
      db: null,
      timeoutMs: 20,
    });
    expect(report.services.gone).toEqual({ state: "down", reason: "unreachable" });
    expect(report.services.slow).toEqual({ state: "down", reason: "timeout" });
  });

  it("checks this Worker's own services by asking its database once", async () => {
    const db = createTestD1();
    const prepare = vi.spyOn(db, "prepare");
    const fetch = vi.fn();
    const report = await checkServices([service("site", "self"), service("admin", "self")], { fetch: fetch as typeof globalThis.fetch, db });
    expect(report.services.site.state).toBe("up");
    expect(report.services.admin.state).toBe("up");
    expect(prepare).toHaveBeenCalledOnce();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("marks this Worker's services down when the database does not answer", async () => {
    const db = createTestD1();
    vi.spyOn(db, "prepare").mockImplementation(() => {
      throw new Error("D1 unavailable");
    });
    const report = await checkServices([service("site", "self")], { fetch: vi.fn() as typeof globalThis.fetch, db });
    expect(report.services.site).toEqual({ state: "down", reason: "database" });
  });

  it("calls this Worker's services up without a database (next dev)", async () => {
    const report = await checkServices([service("site", "self")], { fetch: vi.fn() as typeof globalThis.fetch, db: null });
    expect(report.services.site).toEqual({ state: "up" });
  });
});
