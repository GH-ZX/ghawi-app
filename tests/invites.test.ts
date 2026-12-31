import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTestD1, type TestD1 } from "./helpers/d1";
import { hashPassword, postJson } from "./helpers/requests";

const state = vi.hoisted(() => ({ env: {} as Record<string, unknown>, cookies: new Map<string, string>() }));

vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext: async () => ({ env: state.env }) }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (state.cookies.has(name) ? { name, value: state.cookies.get(name)! } : undefined),
    set: (name: string, value: string) => state.cookies.set(name, value),
    delete: (name: string) => state.cookies.delete(name),
  }),
}));

const { ADMIN_COOKIE, createSessionToken } = await import("../src/lib/admin-auth");
const { DEFAULT_CONFIG, fillTemplate, sanitizeConfig, shownParties, splitTemplate, arabicTokens } = await import("../src/lib/invite");
const { inviteUrl } = await import("../src/lib/invite-domains");
const { parseLogo, tintLogo } = await import("../src/lib/invite-mark");
const config = await import("../src/app/api/admin/invite/config/route");
const guests = await import("../src/app/api/admin/invite/guests/route");
const photos = await import("../src/app/api/admin/invite/photos/route");
const rsvps = await import("../src/app/api/admin/invite/rsvps/route");
const invites = await import("../src/app/api/admin/invites/route");
const accounts = await import("../src/app/api/admin/invite-accounts/route");
const session = await import("../src/app/api/invite/session/route");
const messages = await import("../src/app/api/admin/messages/route");
const ics = await import("../src/app/api/invite/ics/route");

const SECRET = "test-session-secret-0123456789abcdef";
const url = (path: string) => `https://sero.ghawi.app${path}`;
const send = (method: string, path: string, body: unknown) => new Request(url(path), { method, body: JSON.stringify(body) });

describe("the phrases", () => {
  const c = sanitizeConfig({ ...DEFAULT_CONFIG, occasion: "حفل خطوبة", groomShort: "سامر", brideDisplay: "لينا", groomFatherTitle: "الحاج", groomFather: "عمر" });

  it("follow the occasion everywhere", () => {
    expect(fillTemplate(c.texts.kicker, c)).toBe("دعوة حفل خطوبة");
    expect(fillTemplate(c.generalLine, c)).toBe("لحضور حفل خطوبة");
    expect(fillTemplate(c.texts.shareTitle, c)).toBe("سامر ♥ لينا · دعوة حفل خطوبة");
    expect(JSON.stringify(Object.values(c.texts).map((t) => fillTemplate(t, c)))).not.toContain("زفاف");
  });

  it("read the Arabic tokens and the older English ones alike", () => {
    expect(fillTemplate("{groom} و{bride}، {والد العريس}", c)).toBe("سامر ولينا، الحاج عمر");
    expect(arabicTokens("{groomFather} & {bride} {x}")).toBe("{والد العريس} & {اسم العروس} {x}");
  });

  it("point out a token nobody knows, and leave nothing of it on the page", () => {
    expect(splitTemplate("a {groomFater}")).toEqual(["a ", { unknown: "{groomFater}" }]);
    expect(fillTemplate("a {groomFater}b", c)).toBe("a b");
  });

  it("can be blanked, except the buttons", () => {
    const blank = sanitizeConfig({ texts: { kicker: " ", rsvpSend: "" } });
    expect(blank.texts.kicker).toBe("");
    expect(blank.texts.rsvpSend).toBe(DEFAULT_CONFIG.texts.rsvpSend);
  });

  it("hold no one's name by default", () => {
    expect(JSON.stringify(DEFAULT_CONFIG)).not.toMatch(/أحمد|غاوي|كنجو|\+963/);
  });
});

describe("the places", () => {
  const off = { ...DEFAULT_CONFIG.events.men, enabled: false };
  const blank = { ...DEFAULT_CONFIG.events.men, title: "", venue: "", address: "" };

  it("leave out one that is off or empty", () => {
    expect(shownParties({ ...DEFAULT_CONFIG, events: { ...DEFAULT_CONFIG.events, men: off } })).toEqual(["women"]);
    expect(shownParties({ ...DEFAULT_CONFIG, events: { ...DEFAULT_CONFIG.events, men: blank } })).toEqual(["women"]);
  });

  it("show a guest of a removed place what remains", () => {
    expect(shownParties({ ...DEFAULT_CONFIG, events: { ...DEFAULT_CONFIG.events, men: off } }, "men")).toEqual(["women"]);
    expect(shownParties(DEFAULT_CONFIG, "men")).toEqual(["men"]);
  });
});

describe("addresses", () => {
  it("use the subdomain where there is one", () => {
    expect(inviteUrl("sero")).toBe("https://sero.ghawi.app");
    expect(inviteUrl("sero", "haifa")).toBe("https://sero.ghawi.app/haifa");
    expect(inviteUrl("lina", "haifa")).toBe("https://invite.ghawi.app/p/lina/haifa");
  });

  it("are all custom domains in wrangler.jsonc", async () => {
    const { INVITE_DOMAINS, INVITE_ROOT } = await import("../src/lib/invite-domains");
    const wrangler = readFileSync(join(__dirname, "..", "wrangler.jsonc"), "utf8");
    for (const sub of Object.values(INVITE_DOMAINS)) expect(wrangler).toContain(`"pattern": "${sub}.${INVITE_ROOT}"`);
  });
});

describe("an uploaded SVG logo", () => {
  it("takes one colour whatever it was drawn in", () => {
    const text = `<?xml version="1.0"?><svg viewBox="0 0 1 1"><path fill="#123" d="M0 0"/></svg>`;
    const tinted = tintLogo(parseLogo(`data:image/svg+xml;base64,${btoa(text)}`)!, "#ffffff");
    expect(tinted).toMatch(/^<svg viewBox="0 0 1 1"><defs>.*flood-color="#ffffff".*<path fill="#123" d="M0 0"\/><\/g><\/svg>$/);
  });
});

describe("splitting the one invitation (0010, 0011)", () => {
  const MIGRATIONS = join(__dirname, "..", "migrations");
  const files = readdirSync(MIGRATIONS).filter((name) => name.endsWith(".sql")).sort();
  const run = (db: DatabaseSync, from: string, to: string) =>
    files.filter((f) => f >= from && f < to).forEach((f) => db.exec(readFileSync(join(MIGRATIONS, f), "utf8")));
  const all = (db: DatabaseSync, sql: string) => db.prepare(sql).all().map((row) => ({ ...(row as object) }));

  it("gives the edited settings to one, the first wedding's back to the other, and sorts the rest by date", () => {
    const db = new DatabaseSync(":memory:");
    run(db, "0001", "0010");
    const edited = {
      groomShort: "سامر", brideDisplay: "لينا", generalLine: "لحضور حفل زفاف", endedTitle: "تمّ الزواج",
      shareMessage: "{name}، يسعدنا حضوركم حفل زفاف سامر {link}", invitationLine: "ندعوكم لحضور الزفاف",
      events: { men: { title: "", venue: "" }, women: { title: "حفل النساء", venue: "صالة" } }, startsAt: "2027-01-13T17:00",
    };
    db.prepare(`UPDATE invite_settings SET value = ?1, updated_at = '2026-12-30T10:00:00.000Z' WHERE key = 'config'`).run(JSON.stringify(edited));
    db.exec(`INSERT INTO invite_settings (key, value, updated_at) VALUES ('song', '{"version":"1"}', '2026-12-30T00:00:00.000Z'), ('logo', 'data:image/png;base64,AAAA', '2026-12-30T00:00:00.000Z')`);
    db.exec(`INSERT INTO invite_guests (id, slug, name, created_at) VALUES (1, 'old', 'Old', '2026-10-20T00:00:00.000Z'), (2, 'new', 'New', '2026-12-30T00:00:00.000Z')`);
    db.exec(`INSERT INTO invite_rsvps (guest_id, name, attending, created_at) VALUES (1, 'Old', 1, '2026-12-31T00:00:00.000Z'), (NULL, 'Then', 1, '2026-10-21T00:00:00.000Z'), (NULL, 'Now', 1, '2026-12-31T00:00:00.000Z')`);
    db.exec(`INSERT INTO invite_photos (id, width, height, full_type, thumb_type, created_at) VALUES ('p', 1, 1, 'a', 'a', '2026-11-02T00:00:00.000Z')`);
    run(db, "0010", "9");

    expect(all(db, `SELECT id FROM invites ORDER BY id`)).toEqual([{ id: "ahmed" }, { id: "invite" }, { id: "sero" }]);
    const read = (invite: string) => JSON.parse((db.prepare(`SELECT value FROM invite_data WHERE invite = ?1 AND key = 'config'`).get(invite) as { value: string }).value);
    const sero = sanitizeConfig(read("sero"));
    expect(JSON.stringify(sero)).not.toMatch(/زفاف|الزواج/);
    expect([sero.groomShort, sero.generalLine, sero.invitationLine, sero.endedTitle]).toEqual(["سامر", "لحضور حفل خطوبة", "ندعوكم لحضور الخطوبة", "تمّت الخطوبة"]);
    expect(shownParties(sero)).toEqual(["women"]);
    expect(sanitizeConfig(read("ahmed"))).toMatchObject({ groomShort: "أحمد", startsAt: "2026-10-25T20:00", endedTitle: "تمّ الزواج" });
    expect(all(db, `SELECT invite, key FROM invite_data WHERE key <> 'config' ORDER BY invite, key`)).toEqual([
      { invite: "ahmed", key: "logo" }, { invite: "sero", key: "logo" }, { invite: "sero", key: "song" },
    ]);
    // Both logos are the drawn ones, which can take a colour.
    expect(all(db, `SELECT invite FROM invite_data WHERE key = 'logo' AND value LIKE 'data:image/svg+xml%' ORDER BY invite`)).toEqual([{ invite: "ahmed" }, { invite: "sero" }]);
    expect(all(db, `SELECT slug, invite FROM invite_guests ORDER BY id`)).toEqual([{ slug: "old", invite: "ahmed" }, { slug: "new", invite: "sero" }]);
    expect(all(db, `SELECT name, invite FROM invite_rsvps ORDER BY id`)).toEqual([
      { name: "Old", invite: "ahmed" }, { name: "Then", invite: "ahmed" }, { name: "Now", invite: "sero" },
    ]);
    expect(all(db, `SELECT invite FROM invite_photos`)).toEqual([{ invite: "ahmed" }]);
    // Sero has an account, and nobody can use it before the admin sets its password.
    expect(all(db, `SELECT id, owner FROM invites ORDER BY id`)).toEqual([{ id: "ahmed", owner: null }, { id: "invite", owner: null }, { id: "sero", owner: "sero" }]);
    expect(all(db, `SELECT username, password_hash FROM invite_accounts`)).toEqual([{ username: "sero", password_hash: null }]);
    // What the site ran on is still there, should this have to be undone.
    expect(all(db, `SELECT key FROM invite_settings ORDER BY key`)).toEqual([{ key: "config" }, { key: "logo" }, { key: "song" }]);
  });

  it("makes only the general invitation on a new database", () => {
    const db = createTestD1();
    expect(db.rows(`SELECT id FROM invites`)).toEqual([{ id: "invite" }]);
    expect(db.rows(`SELECT * FROM invite_data`)).toEqual([]);
  });
});

describe("who may edit what", () => {
  let db: TestD1;
  // Made up here, and used nowhere else.
  const PASS = "a-long-test-phrase";
  const asAdmin = async () => state.cookies.set(ADMIN_COOKIE, await createSessionToken(SECRET, "admin"));
  const signIn = (username: string, password: string, ip?: string) => session.POST(postJson(url("/api/invite/session"), { username, password }, ip));
  const readConfig = (invite: string) => config.GET(new Request(url(`/api/admin/invite/config?invite=${invite}`)));

  async function account(change: Record<string, unknown>, method: "POST" | "PATCH" = "PATCH"): Promise<{ status: number; error?: string }> {
    const before = new Map(state.cookies);
    await asAdmin();
    const response = await accounts[method](send(method, "/api/admin/invite-accounts", change));
    state.cookies.clear();
    before.forEach((value, key) => state.cookies.set(key, value));
    return { status: response.status, error: ((await response.json()) as { error?: string }).error };
  }

  beforeEach(async () => {
    db = createTestD1();
    state.env = {
      CONTACT_DB: db,
      ADMIN_USERNAME: "Boss",
      ADMIN_PASSWORD_HASH: await hashPassword("the-admins-own"),
      ADMIN_SESSION_SECRET: SECRET,
      INVITE_PHOTOS: { put: async () => undefined, delete: async () => undefined, list: async () => ({ objects: [] }) },
    };
    state.cookies.clear();
    db.sqlite.exec(`INSERT INTO invites (id, label) VALUES ('sero', 'Sero'), ('lina', 'Lina')`);
    db.sqlite.exec(`INSERT INTO invite_guests (id, slug, name, invite) VALUES (1, 'a', 'A', 'sero'), (2, 'b', 'B', 'lina')`);
    db.sqlite.exec(`INSERT INTO invite_rsvps (id, name, attending, invite) VALUES (1, 'A', 1, 'sero'), (2, 'B', 1, 'lina')`);
    db.sqlite.exec(`INSERT INTO invite_photos (id, width, height, full_type, thumb_type, invite) VALUES ('00000000-0000-0000-0000-000000000000', 1, 1, 'a', 'a', 'lina')`);
    db.sqlite.exec(`INSERT INTO invite_accounts (username, name) VALUES ('sero', 'Sero')`);
    db.sqlite.exec(`UPDATE invites SET owner = 'sero' WHERE id = 'sero'`);
  });

  it("lets nobody in without an account, or before it has a password", async () => {
    expect((await readConfig("sero")).status).toBe(401);
    for (const [name, password] of [["sero", ""], ["sero", "anything-at-all"], ["nobody", PASS], ["", ""]]) expect((await signIn(name, password)).status).toBe(401);
    expect(state.cookies.size).toBe(0);
  });

  it("keeps only a salted hash, and refuses a password that is easy to guess", async () => {
    expect((await account({ username: "sero", password: "short" })).error).toBe("short_password");
    for (const weak of ["12345678", "Sero-2027", "aaaaaaaaaa", "password1"]) expect((await account({ username: "sero", password: weak })).error).toBe("weak_password");
    expect((await account({ username: "sero", password: PASS })).status).toBe(200);
    const [{ password_hash }] = db.rows<{ password_hash: string }>(`SELECT password_hash FROM invite_accounts`);
    expect(password_hash).toMatch(/^pbkdf2\$100000\$/);
    expect(password_hash).not.toContain(PASS);
    await asAdmin();
    expect(await (await accounts.GET()).text()).not.toContain("pbkdf2");
  });

  it("lets a person edit their invitation and nothing else", async () => {
    await account({ username: "sero", password: PASS });
    expect((await signIn(" Sero ", PASS)).status).toBe(200);

    const saved = await config.PUT(send("PUT", "/api/admin/invite/config?invite=sero", { config: { groomShort: "سامر" } }));
    expect(((await saved.json()) as { config: { groomShort: string } }).config.groomShort).toBe("سامر");
    const list = (await (await guests.GET(new Request(url("/api/admin/invite/guests?invite=sero")))).json()) as { guests: { slug: string }[] };
    expect(list.guests.map((g) => g.slug)).toEqual(["a"]);

    for (const other of ["lina", "invite"]) {
      expect((await readConfig(other)).status).toBe(401);
      expect((await guests.GET(new Request(url(`/api/admin/invite/guests?invite=${other}`)))).status).toBe(401);
      expect((await photos.GET(new Request(url(`/api/admin/invite/photos?invite=${other}`)))).status).toBe(401);
    }
    expect((await invites.GET()).status).toBe(401);
    expect((await accounts.GET()).status).toBe(401);
    expect((await accounts.PATCH(send("PATCH", "/api/admin/invite-accounts", { username: "sero", password: "another-long-one" }))).status).toBe(401);
    expect((await invites.PATCH(send("PATCH", "/api/admin/invites", { id: "lina", owner: "sero" }))).status).toBe(401);
    expect((await messages.GET(new Request(url("/api/admin/messages")))).status).toBe(401);
    // Another invitation's guest, reply or photo, asked for under their own.
    await guests.DELETE(new Request(url("/api/admin/invite/guests?invite=sero&id=2"), { method: "DELETE" }));
    await rsvps.DELETE(new Request(url("/api/admin/invite/rsvps?invite=sero&id=2"), { method: "DELETE" }));
    await photos.DELETE(new Request(url("/api/admin/invite/photos?invite=sero&id=00000000-0000-0000-0000-000000000000"), { method: "DELETE" }));
    expect(db.rows(`SELECT id FROM invite_guests WHERE id = 2`)).toHaveLength(1);
    expect(db.rows(`SELECT id FROM invite_rsvps WHERE id = 2`)).toHaveLength(1);
    expect(db.rows(`SELECT id FROM invite_photos`)).toHaveLength(1);
  });

  it("does not take a person's session for the admin's", async () => {
    await account({ username: "sero", password: PASS });
    await signIn("sero", PASS);
    state.cookies.set(ADMIN_COOKIE, [...state.cookies.values()][0]);
    expect((await invites.GET()).status).toBe(401);
  });

  it("signs a person out when their password changes, on a pause, and when the invitation moves on", async () => {
    await account({ username: "sero", password: PASS });
    await signIn("sero", PASS);
    expect((await readConfig("sero")).status).toBe(200);
    await account({ username: "sero", password: "a-second-phrase" });
    expect((await readConfig("sero")).status).toBe(401);
    expect((await signIn("sero", PASS)).status).toBe(401);
    expect((await signIn("sero", "a-second-phrase")).status).toBe(200);

    await account({ username: "sero", active: false });
    expect((await readConfig("sero")).status).toBe(401);
    expect((await signIn("sero", "a-second-phrase")).status).toBe(401);
    await account({ username: "sero", active: true });
    expect((await signIn("sero", "a-second-phrase")).status).toBe(200);

    db.sqlite.exec(`UPDATE invites SET owner = NULL`);
    expect((await readConfig("sero")).status).toBe(401);
  });

  it("lets the site's admin in with the sign-in they have, over everything", async () => {
    expect((await signIn("boss", "wrong-one")).status).toBe(401);
    expect((await signIn("boss", "the-admins-own")).status).toBe(200);
    expect((await invites.GET()).status).toBe(200);
    expect((await readConfig("lina")).status).toBe(200);
    expect((await account({ username: "boss", name: "x", password: PASS, invite: "" }, "POST")).error).toBe("bad_username");
    await session.DELETE();
    expect((await invites.GET()).status).toBe(401);
  });

  it("leaves no admin session behind when somebody else signs in", async () => {
    await account({ username: "sero", password: PASS });
    await signIn("boss", "the-admins-own");
    await signIn("sero", PASS);
    expect((await invites.GET()).status).toBe(401);
    expect((await readConfig("sero")).status).toBe(200);
  });

  it("stops guessing after eight tries, and guesses at one name from many places after thirty", async () => {
    await account({ username: "sero", password: PASS });
    for (let i = 0; i < 8; i += 1) expect((await signIn("sero", "wrong", "198.51.100.9")).status).toBe(401);
    expect((await signIn("sero", PASS, "198.51.100.9")).status).toBe(429);
    expect((await signIn("sero", PASS, "198.51.100.10")).status).toBe(200);
    for (let i = 0; i < 30; i += 1) await signIn("boss", "wrong", `203.0.113.${i}`);
    expect((await signIn("boss", "the-admins-own", "203.0.113.99")).status).toBe(429);
  });

  it("makes an account with an invitation of its own, or one nobody has", async () => {
    expect((await account({ username: "omar", name: "Omar", password: PASS, invite: "new" }, "POST")).status).toBe(200);
    expect(db.rows(`SELECT owner, label FROM invites WHERE id = 'omar'`)).toEqual([{ owner: "omar", label: "Omar" }]);
    expect((await account({ username: "omar", name: "Omar", password: PASS, invite: "" }, "POST")).error).toBe("username_taken");
    expect((await account({ username: "rami", name: "Rami", password: PASS, invite: "sero" }, "POST")).error).toBe("invite_taken");
    expect((await account({ username: "rami", name: "Rami", password: PASS, invite: "invite" }, "POST")).error).toBe("general_invite");
    expect((await account({ username: "lina", name: "Lina", password: PASS, invite: "new" }, "POST")).error).toBe("invite_taken");
    expect(db.rows(`SELECT username FROM invite_accounts WHERE username IN ('rami', 'lina')`)).toEqual([]);
    expect((await account({ username: "lina", name: "Lina", password: PASS, invite: "lina" }, "POST")).status).toBe(200);
    await signIn("lina", PASS);
    expect((await readConfig("lina")).status).toBe(200);
    expect((await readConfig("omar")).status).toBe(401);

    await asAdmin();
    await accounts.DELETE(new Request(url("/api/admin/invite-accounts?username=lina"), { method: "DELETE" }));
    state.cookies.delete(ADMIN_COOKIE);
    expect((await readConfig("lina")).status).toBe(401);
    expect(db.rows(`SELECT owner FROM invites WHERE id = 'lina'`)).toEqual([{ owner: null }]);
  });

  it("starts a new invitation as a copy of the general one, and deletes it whole", async () => {
    await asAdmin();
    await config.PUT(send("PUT", "/api/admin/invite/config?invite=invite", { config: { opening: "أهلاً" } }));
    expect((await invites.POST(send("POST", "/api/admin/invites", { id: "omar", label: "Omar" }))).status).toBe(200);
    expect((await invites.POST(send("POST", "/api/admin/invites", { id: "omar", label: "Omar" }))).status).toBe(409);
    const copy = (await (await config.GET(new Request(url("/api/admin/invite/config?invite=omar")))).json()) as { config: { opening: string } };
    expect(copy.config.opening).toBe("أهلاً");
    expect((await invites.DELETE(new Request(url("/api/admin/invites?id=sero"), { method: "DELETE" }))).status).toBe(409);
    expect((await invites.DELETE(new Request(url("/api/admin/invites?id=lina"), { method: "DELETE" }))).status).toBe(200);
    expect(db.rows(`SELECT id FROM invite_guests`)).toEqual([{ id: 1 }]);
    expect(db.rows(`SELECT id FROM invite_photos`)).toEqual([]);
  });
});

describe("the calendar file", () => {
  it("names the occasion and refuses a place the invitation doesn't have", async () => {
    const db = createTestD1();
    state.env = { CONTACT_DB: db };
    const c = { ...DEFAULT_CONFIG, occasion: "حفل خطوبة", groomShort: "سامر", events: { ...DEFAULT_CONFIG.events, men: { ...DEFAULT_CONFIG.events.men, enabled: false } } };
    db.sqlite.prepare(`INSERT INTO invite_data (invite, key, value) VALUES ('invite', 'config', ?1)`).run(JSON.stringify(c));
    const get = (query: string) => ics.GET(new Request(url(`/api/invite/ics?${query}`)));
    expect((await get("invite=invite&party=men")).status).toBe(404);
    expect((await get("invite=nobody&party=women")).status).toBe(404);
    expect((await (await get("invite=invite&party=women")).text()).replace(/\r\n /g, "")).toContain("SUMMARY:حفل النساء · حفل خطوبة سامر");
  });
});
