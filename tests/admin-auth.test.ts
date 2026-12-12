import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestD1, type TestD1 } from "./helpers/d1";
import { hashPassword, postJson } from "./helpers/requests";

/* The Worker env and the cookie jar the login route reaches for. */
const state = vi.hoisted(() => ({
  env: {} as Record<string, unknown>,
  cookies: new Map<string, { value: string; options: Record<string, unknown> }>(),
}));

vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: async () => ({ env: state.env }),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (state.cookies.has(name) ? { name, value: state.cookies.get(name)!.value } : undefined),
    set: (name: string, value: string, options: Record<string, unknown> = {}) => state.cookies.set(name, { value, options }),
    delete: (name: string) => state.cookies.delete(name),
  }),
}));

const { ADMIN_COOKIE, createSessionToken, parseStoredHash, verifyPassword, verifySessionToken } = await import("../src/lib/admin-auth");
const { POST: login } = await import("../src/app/api/admin/login/route");

const SECRET = "test-session-secret-0123456789abcdef";

describe("passwords", () => {
  it("accepts the right password and rejects a wrong one", async () => {
    const stored = await hashPassword("correct horse");
    expect(await verifyPassword("correct horse", stored)).toBe(true);
    expect(await verifyPassword("correct hors", stored)).toBe(false);
    expect(await verifyPassword("", stored)).toBe(false);
  });

  it("rejects a missing or malformed stored hash instead of throwing", async () => {
    expect(await verifyPassword("x", undefined)).toBe(false);
    expect(await verifyPassword("x", "")).toBe(false);
    expect(await verifyPassword("x", "sha1$1000$abc$def")).toBe(false);
    expect(await verifyPassword("x", "pbkdf2$0$abc$def")).toBe(false);
    expect(await verifyPassword("x", "pbkdf2$1000$!!!$???")).toBe(false);
  });

  it("reads the format scripts/hash-password.mjs prints", () => {
    const parsed = parseStoredHash("pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=");
    expect(parsed?.iterations).toBe(100000);
    expect(parsed?.salt.length).toBe(16);
    expect(parsed?.hash.length).toBe(32);
  });
});

describe("session tokens", () => {
  afterEach(() => vi.useRealTimers());

  it("verifies a token signed with the same secret", async () => {
    const token = await createSessionToken(SECRET, "admin");
    expect(await verifySessionToken(SECRET, token)).toBe(true);
  });

  it("rejects a token signed with another secret", async () => {
    const token = await createSessionToken("another-secret", "admin");
    expect(await verifySessionToken(SECRET, token)).toBe(false);
  });

  it("rejects a token whose payload was changed", async () => {
    const token = await createSessionToken(SECRET, "admin");
    const [, signature] = token.split(".");
    const forged = Buffer.from(`admin.${Date.now() + 10 * 365 * 86_400_000}`).toString("base64url");
    expect(await verifySessionToken(SECRET, `${forged}.${signature}`)).toBe(false);
  });

  it("expires after eight hours", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T10:00:00Z"));
    const token = await createSessionToken(SECRET, "admin");
    vi.setSystemTime(new Date("2026-12-01T17:59:00Z"));
    expect(await verifySessionToken(SECRET, token)).toBe(true);
    vi.setSystemTime(new Date("2026-12-01T18:00:01Z"));
    expect(await verifySessionToken(SECRET, token)).toBe(false);
  });

  it("rejects empty and garbage cookies", async () => {
    for (const value of [undefined, "", ".", "abc", "abc.", ".abc", "a.b.c"]) {
      expect(await verifySessionToken(SECRET, value)).toBe(false);
    }
  });
});

describe("POST /api/admin/login", () => {
  const URL = "https://ghawi.app/api/admin/login";
  let db: TestD1;

  beforeEach(async () => {
    db = createTestD1();
    state.cookies.clear();
    state.env = {
      ADMIN_USERNAME: "owner",
      ADMIN_PASSWORD_HASH: await hashPassword("s3cret-pass"),
      ADMIN_SESSION_SECRET: SECRET,
      CONTACT_DB: db,
    };
  });

  const attempt = (username: string, password: string, ip?: string) => login(postJson(URL, { username, password }, ip));

  it("signs in with the right credentials and sets a valid HttpOnly session cookie", async () => {
    const response = await attempt("owner", "s3cret-pass");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers.get("Cache-Control")).toBe("no-store");

    const cookie = state.cookies.get(ADMIN_COOKIE);
    expect(cookie).toBeDefined();
    expect(cookie!.options).toMatchObject({ httpOnly: true, secure: true, sameSite: "strict" });
    expect(await verifySessionToken(SECRET, cookie!.value)).toBe(true);
  });

  it("answers a wrong password and a wrong username the same way", async () => {
    const wrongPassword = await attempt("owner", "nope");
    const wrongUser = await attempt("someone", "s3cret-pass");
    for (const response of [wrongPassword, wrongUser]) {
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ ok: false, error: "invalid_credentials" });
    }
    expect(state.cookies.has(ADMIN_COOKIE)).toBe(false);
  });

  it("locks an IP out after eight failures, even for the right password", async () => {
    for (let i = 0; i < 8; i += 1) expect((await attempt("owner", `wrong-${i}`)).status).toBe(401);

    const locked = await attempt("owner", "s3cret-pass");
    expect(locked.status).toBe(429);
    expect(await locked.json()).toEqual({ ok: false, error: "locked" });
    expect(state.cookies.has(ADMIN_COOKIE)).toBe(false);

    // Another address is not affected.
    expect((await attempt("owner", "s3cret-pass", "198.51.100.20")).status).toBe(200);
  });

  it("lets the IP try again once the lockout window has passed, with a fresh count", async () => {
    for (let i = 0; i < 8; i += 1) await attempt("owner", "wrong");
    db.sqlite.prepare(`UPDATE admin_login_attempts SET last_attempt = ?1`).run(new Date(Date.now() - 16 * 60_000).toISOString());

    expect((await attempt("owner", "wrong")).status).toBe(401);
    expect(db.rows<{ attempts: number }>(`SELECT attempts FROM admin_login_attempts`)[0].attempts).toBe(1);
    expect((await attempt("owner", "s3cret-pass")).status).toBe(200);
  });

  it("clears the IP's strikes on a successful sign-in", async () => {
    await attempt("owner", "wrong");
    await attempt("owner", "wrong");
    expect(db.rows(`SELECT * FROM admin_login_attempts`)).toHaveLength(1);
    expect((await attempt("owner", "s3cret-pass")).status).toBe(200);
    expect(db.rows(`SELECT * FROM admin_login_attempts`)).toHaveLength(0);
  });

  it("fails closed when the throttle table cannot be read", async () => {
    db.sqlite.exec(`DROP TABLE admin_login_attempts`);
    const response = await attempt("owner", "s3cret-pass");
    expect(response.status).toBe(503);
    expect(state.cookies.has(ADMIN_COOKIE)).toBe(false);
  });

  it("refuses to run without its secrets", async () => {
    state.env = { ADMIN_USERNAME: "owner", CONTACT_DB: db };
    const response = await attempt("owner", "s3cret-pass");
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false, error: "not_configured" });
  });

  it("rejects a body that is not JSON", async () => {
    const response = await login(postJson(URL, "username=owner"));
    expect(response.status).toBe(400);
  });
});
