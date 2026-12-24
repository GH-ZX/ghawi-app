import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTestD1 } from "./helpers/d1";

const state = vi.hoisted(() => ({ env: {} as Record<string, unknown>, cookie: undefined as string | undefined }));
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext: async () => ({ env: state.env }) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (state.cookie ? { value: state.cookie } : undefined) }) }));

const { createSessionToken } = await import("../src/lib/admin-auth");
const { GET, POST } = await import("../src/app/api/trade/[...name]/route");
const { GET: page } = await import("../src/app/trade/route");

const SESSION = "test-session-secret-0123456789abcdef";
const PUSH = "test-push-secret-0123456789abcdefghij";
const at = (path: string) => ({ params: Promise.resolve({ name: path.split("/") }) });
const read = (path: string) => GET(new Request("https://trade.ghawi.app/"), at(path));
const push = (body: unknown, secret = PUSH) =>
  POST(new Request("https://trade.ghawi.app/", { method: "POST", body: JSON.stringify(body), headers: { authorization: `Bearer ${secret}` } }), at("push"));

describe("trade.ghawi.app", () => {
  beforeEach(async () => {
    state.env = { CONTACT_DB: createTestD1(), ADMIN_SESSION_SECRET: SESSION, TRADE_PUSH_SECRET: PUSH };
    state.cookie = await createSessionToken(SESSION, "owner");
  });

  it("shows nothing to someone who is not signed in", async () => {
    await push({ state: { ready: true } });
    for (const cookie of [undefined, "forged.token"]) {
      state.cookie = cookie;
      expect((await read("state")).status).toBe(401);
      const home = await page();
      expect(home.status).toBe(307);
      expect(await home.text()).toBe("");
    }
  });

  it("takes data only with the secret, and never when none is set", async () => {
    expect((await push({ state: 1 }, "wrong")).status).toBe(401);
    expect((await push({ state: 1 }, "")).status).toBe(401);
    state.env.TRADE_PUSH_SECRET = undefined;
    expect((await push({ state: 1 }, "")).status).toBe(401);
    expect((await push({ state: 1 }, "undefined")).status).toBe(401);
    expect((await read("state")).status).toBe(503);
  });

  it("gives the owner the latest copy, and ignores unknown parts", async () => {
    await push({ state: { v: 1 }, "candles-BTCUSDT": [[1]], site_theme: "x" });
    await push({ state: { v: 2 } });
    expect(await (await read("state")).json()).toEqual({ v: 2 });
    expect(await (await read("candles/BTCUSDT")).json()).toEqual([[1]]);
    expect((await read("site_theme")).status).toBe(404);
    expect((await page()).status).toBe(200);
  });

  it("counts the bot's age from now, and picks one practice chart", async () => {
    await push({ bot: { bot: { at: new Date(Date.now() - 600_000).toISOString(), age_s: 1 } }, scenarios: [{ coin: "A" }] });
    const { bot } = (await (await read("bot")).json()) as { bot: { age_s: number } };
    expect(bot.age_s).toBeGreaterThan(590);
    expect(await (await read("scenario")).json()).toEqual({ coin: "A" });
  });

  it("passes the owner's pause order to the server, and takes one from nobody else", async () => {
    const order = (body: unknown, headers: Record<string, string> = { "x-gh-trader": "1" }) =>
      POST(new Request("https://trade.ghawi.app/", { method: "POST", body: JSON.stringify(body), headers }), at("control"));
    await push({ extra: { mood: [10], control: { paused: false, at: 5 } } });
    expect((await order({ paused: true }, {})).status).toBe(403);
    expect((await order({ paused: "yes" })).status).toBe(400);
    expect((await (await push({ control: { paused: true, at: 9e9 } })).json()) as object).toMatchObject({ saved: 0, control: null });

    expect((await order({ paused: true })).status).toBe(200);
    expect(await (await read("extra")).json()).toMatchObject({ mood: [10], control: { paused: true } });
    expect(await (await push({ state: 1 })).json()).toMatchObject({ control: { paused: true } });

    // A newer order given on the home server is the one shown.
    await push({ extra: { control: { paused: false, at: Date.now() / 1000 + 5 } } });
    expect(await (await read("extra")).json()).toMatchObject({ control: { paused: false } });

    state.cookie = undefined;
    expect((await order({ paused: false })).status).toBe(401);
  });

  it("keeps the app's own files behind the sign-in, and the server cannot replace them", async () => {
    await push({ ui: { "app.js": "evil" } });
    expect((await read("ui/app.js")).status).toBe(404);
    const db = state.env.CONTACT_DB as D1Database;
    await db.prepare("INSERT INTO site_settings (key, value) VALUES ('trade:ui', ?1)").bind(JSON.stringify({ "app.js": "let a", secret: "x" })).run();
    const file = await read("ui/app.js");
    expect(file.headers.get("content-type")).toContain("text/javascript");
    expect(await file.text()).toBe("let a");
    expect((await read("ui/secret")).status).toBe(404);
    expect((await read("ui")).status).toBe(404);
    state.cookie = undefined;
    expect((await read("ui/app.js")).status).toBe(401);
  });

  it("plays lesson videos in pieces, for the owner only", async () => {
    const bytes = new TextEncoder().encode("0123456789");
    state.env.TRADE_MEDIA = {
      get: async (key: string, { range }: { range: Headers }) => {
        if (key !== "lesson-1.mp4") return null;
        const [, from, to] = /bytes=(\d+)-(\d+)/.exec(range.get("range") ?? "") ?? [];
        const [offset, last] = from ? [Number(from), Number(to)] : [0, 9];
        return { body: new Blob([bytes.slice(offset, last + 1)]).stream(), size: 10, range: { offset, length: last + 1 - offset } };
      },
    };
    const play = (file: string, headers: Record<string, string> = {}) => GET(new Request("https://trade.ghawi.app/", { headers }), at(`media/${file}`));
    const part = await play("lesson-1.mp4", { range: "bytes=2-4" });
    expect([part.status, part.headers.get("content-range"), await part.text()]).toEqual([206, "bytes 2-4/10", "234"]);
    expect(await (await play("lesson-1.mp4")).text()).toBe("0123456789");
    for (const bad of ["lesson-2.mp4", "other.txt", "../lesson-1.mp4"]) expect((await play(bad)).status).toBe(404);
    state.cookie = undefined;
    expect((await play("lesson-1.mp4")).status).toBe(401);
  });
});
