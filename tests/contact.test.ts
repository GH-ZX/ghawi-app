import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestD1, type TestD1 } from "./helpers/d1";
import { postJson } from "./helpers/requests";

const state = vi.hoisted(() => ({ env: {} as Record<string, unknown> }));

vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: async () => ({ env: state.env }),
}));

const { POST: contact } = await import("../src/app/api/contact/route");

const URL = "https://ghawi.app/api/contact";

const VALID = {
  name: "Sara K",
  email: "sara@example.com",
  topic: "website",
  budget: "mid",
  message: "I would like a store for my bakery, in Arabic and English.",
  locale: "en",
};

type MessageRow = { name: string; email: string; topic: string | null; message: string; ip: string; notified: number };

describe("POST /api/contact", () => {
  let db: TestD1;

  beforeEach(() => {
    db = createTestD1();
    state.env = { CONTACT_DB: db };
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "info").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const send = (body: unknown, ip?: string) => contact(postJson(URL, body, ip));
  const messages = () => db.rows<MessageRow>(`SELECT * FROM contact_messages ORDER BY id`);

  it("stores a valid message and counts it as a lead", async () => {
    const response = await send(VALID);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, persisted: true, notified: false });

    const [row] = messages();
    expect(row).toMatchObject({ name: "Sara K", email: "sara@example.com", topic: "website", ip: "203.0.113.7" });
    expect(db.rows(`SELECT kind, label, locale, count FROM site_events`)).toEqual([{ kind: "lead", label: "website", locale: "en", count: 1 }]);
  });

  it.each([
    [{ name: "S" }, "name_required"],
    [{ email: "not-an-email" }, "email_invalid"],
    [{ email: "sara@example" }, "email_invalid"],
    [{ message: "hi there" }, "message_too_short"],
    [{ topic: "<script>" }, "topic_invalid"],
  ])("rejects %o with %s and stores nothing", async (change, error) => {
    const response = await send({ ...VALID, ...change });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ ok: false, error });
    expect(messages()).toHaveLength(0);
  });

  it("rejects a body that is not JSON", async () => {
    expect((await send("name=Sara")).status).toBe(400);
  });

  it("strips control characters and trims to the field limits", async () => {
    await send({ ...VALID, name: `  Sa\u0000ra\u0007 ${"x".repeat(200)}`, message: `Line one\nLine\u001B two ${"y".repeat(5000)}` });
    const [row] = messages();
    expect(row.name.startsWith("Sara ")).toBe(true);
    expect(row.name).toHaveLength(100);
    expect(row.message.startsWith("Line one\nLine two")).toBe(true);
    expect(row.message).toHaveLength(4000);
  });

  it("drops an unknown budget instead of failing", async () => {
    expect((await send({ ...VALID, budget: "$$$ lots" })).status).toBe(200);
    expect(db.rows<{ budget: string | null }>(`SELECT budget FROM contact_messages`)[0].budget).toBeNull();
  });

  it("answers a filled honeypot like a success but keeps nothing", async () => {
    const response = await send({ ...VALID, company: "Spam Inc" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, persisted: false, notified: false });
    expect(messages()).toHaveLength(0);
  });

  it("allows five messages an hour per IP, then refuses", async () => {
    for (let i = 0; i < 5; i += 1) expect((await send(VALID)).status).toBe(200);
    const sixth = await send(VALID);
    expect(sixth.status).toBe(429);
    expect(await sixth.json()).toMatchObject({ error: "rate_limited" });
    expect(messages()).toHaveLength(5);

    // Someone else is not affected.
    expect((await send(VALID, "198.51.100.20")).status).toBe(200);
  });

  it("forgets messages older than the hour", async () => {
    for (let i = 0; i < 5; i += 1) await send(VALID);
    db.sqlite.prepare(`UPDATE contact_messages SET created_at = ?1`).run(new Date(Date.now() - 61 * 60_000).toISOString());
    expect((await send(VALID)).status).toBe(200);
  });

  describe("Turnstile", () => {
    it("requires a token once a secret is configured", async () => {
      state.env = { CONTACT_DB: db, TURNSTILE_SECRET: "ts-secret" };
      const response = await send(VALID);
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: "turnstile_failed" });
      expect(messages()).toHaveLength(0);
    });

    it("accepts a token Cloudflare confirms", async () => {
      state.env = { CONTACT_DB: db, TURNSTILE_SECRET: "ts-secret" };
      const verify = vi.fn(async () => Response.json({ success: true }));
      vi.stubGlobal("fetch", verify);
      expect((await send({ ...VALID, "cf-turnstile-response": "token" })).status).toBe(200);
      expect(verify).toHaveBeenCalledOnce();
    });

    it("fails closed when Cloudflare cannot be reached", async () => {
      state.env = { CONTACT_DB: db, TURNSTILE_SECRET: "ts-secret" };
      vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("network down"); }));
      expect((await send({ ...VALID, "cf-turnstile-response": "token" })).status).toBe(400);
      expect(messages()).toHaveLength(0);
    });
  });

  describe("email notification", () => {
    it("mails the message with the visitor's text escaped, and marks it notified", async () => {
      const mail = vi.fn(async () => ({}));
      state.env = { CONTACT_DB: db, EMAIL: { send: mail }, CONTACT_TO_EMAIL: "me@example.com", CONTACT_FROM_EMAIL: "site@example.com" };

      const response = await send({ ...VALID, name: "<b>Sara</b>", message: "<img src=x onerror=alert(1)> please call me" });
      expect(await response.json()).toEqual({ ok: true, persisted: true, notified: true });

      expect(mail).toHaveBeenCalledOnce();
      const sent = (mail.mock.calls[0] as unknown as [{ html: string; replyTo: string; to: string }])[0];
      expect(sent.to).toBe("me@example.com");
      expect(sent.replyTo).toBe("sara@example.com");
      expect(sent.html).not.toContain("<img src=x");
      expect(sent.html).toContain("&lt;img src=x onerror=alert(1)&gt;");
      expect(sent.html).not.toContain("<b>Sara</b>");
      expect(messages()[0].notified).toBe(1);
    });

    it("still reports success when the mail fails, since the message is stored", async () => {
      const mail = vi.fn(async () => { throw new Error("mail down"); });
      state.env = { CONTACT_DB: db, EMAIL: { send: mail }, CONTACT_TO_EMAIL: "me@example.com", CONTACT_FROM_EMAIL: "site@example.com" };
      expect(await (await send(VALID)).json()).toEqual({ ok: true, persisted: true, notified: false });
      expect(messages()[0].notified).toBe(0);
    });
  });

  it("still validates and answers without a database", async () => {
    state.env = {};
    expect(await (await send(VALID)).json()).toEqual({ ok: true, persisted: false, notified: false });
  });
});
