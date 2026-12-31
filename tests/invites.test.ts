import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTestD1, type TestD1 } from "./helpers/d1";
import { postJson } from "./helpers/requests";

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
const invites = await import("../src/app/api/admin/invites/route");
const owner = await import("../src/app/api/invite/owner/route");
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
  const asAdmin = async () => state.cookies.set(ADMIN_COOKIE, await createSessionToken(SECRET, "admin"));
  const signIn = (invite: string, code: string, ip?: string) => owner.POST(postJson(url("/api/invite/owner"), { invite, code }, ip));

  async function codeFor(id: string): Promise<string> {
    await asAdmin();
    const { code } = (await (await invites.PATCH(send("PATCH", "/api/admin/invites", { id, code: "new" }))).json()) as { code: string };
    state.cookies.clear();
    return code;
  }

  beforeEach(() => {
    db = createTestD1();
    state.env = { CONTACT_DB: db, ADMIN_SESSION_SECRET: SECRET, INVITE_PHOTOS: { put: async () => undefined, delete: async () => undefined } };
    state.cookies.clear();
    db.sqlite.exec(`INSERT INTO invites (id, label) VALUES ('sero', 'Sero'), ('lina', 'Lina')`);
    db.sqlite.exec(`INSERT INTO invite_guests (id, slug, name, invite) VALUES (1, 'a', 'A', 'sero'), (2, 'b', 'B', 'lina')`);
    db.sqlite.exec(`INSERT INTO invite_photos (id, width, height, full_type, thumb_type, invite) VALUES ('00000000-0000-0000-0000-000000000000', 1, 1, 'a', 'a', 'lina')`);
  });

  it("lets nobody in without a session or a code", async () => {
    expect((await config.GET(new Request(url("/api/admin/invite/config?invite=sero")))).status).toBe(401);
    expect((await signIn("sero", "anything")).status).toBe(401);
    expect((await signIn("sero", "")).status).toBe(401);
  });

  it("lets an owner edit their invitation and nothing else", async () => {
    const code = await codeFor("sero");
    expect(code).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
    expect((await signIn("sero", ` ${code.toUpperCase().replace(/-/g, " ")} `)).status).toBe(200);

    const saved = await config.PUT(send("PUT", "/api/admin/invite/config?invite=sero", { config: { groomShort: "سامر" } }));
    expect(((await saved.json()) as { config: { groomShort: string } }).config.groomShort).toBe("سامر");
    const list = (await (await guests.GET(new Request(url("/api/admin/invite/guests?invite=sero")))).json()) as { guests: { slug: string }[] };
    expect(list.guests.map((g) => g.slug)).toEqual(["a"]);

    expect((await config.GET(new Request(url("/api/admin/invite/config?invite=lina")))).status).toBe(401);
    expect((await invites.GET()).status).toBe(401);
    expect((await messages.GET(new Request(url("/api/admin/messages")))).status).toBe(401);
    // Another invitation's guest or photo, asked for under their own.
    await guests.DELETE(new Request(url("/api/admin/invite/guests?invite=sero&id=2"), { method: "DELETE" }));
    await photos.DELETE(new Request(url("/api/admin/invite/photos?invite=sero&id=00000000-0000-0000-0000-000000000000"), { method: "DELETE" }));
    expect(db.rows(`SELECT id FROM invite_guests WHERE id = 2`)).toHaveLength(1);
    expect(db.rows(`SELECT id FROM invite_photos`)).toHaveLength(1);
  });

  it("does not take an owner's session for the admin's", async () => {
    await signIn("sero", await codeFor("sero"));
    state.cookies.set(ADMIN_COOKIE, [...state.cookies.values()][0]);
    expect((await invites.GET()).status).toBe(401);
  });

  it("signs an owner out when the code changes or stops", async () => {
    const first = await codeFor("sero");
    await signIn("sero", first);
    const session = new Map(state.cookies);
    const second = await codeFor("sero");
    session.forEach((value, key) => state.cookies.set(key, value));
    expect((await config.GET(new Request(url("/api/admin/invite/config?invite=sero")))).status).toBe(401);
    expect((await signIn("sero", first)).status).toBe(401);
    expect((await signIn("sero", second)).status).toBe(200);
    await asAdmin();
    await invites.PATCH(send("PATCH", "/api/admin/invites", { id: "sero", code: "off" }));
    state.cookies.delete(ADMIN_COOKIE);
    expect((await config.GET(new Request(url("/api/admin/invite/config?invite=sero")))).status).toBe(401);
  });

  it("stops guessing after eight tries", async () => {
    const code = await codeFor("sero");
    for (let i = 0; i < 8; i += 1) expect((await signIn("sero", "wrong", "198.51.100.9")).status).toBe(401);
    expect((await signIn("sero", code, "198.51.100.9")).status).toBe(429);
    expect((await signIn("sero", code, "198.51.100.10")).status).toBe(200);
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
