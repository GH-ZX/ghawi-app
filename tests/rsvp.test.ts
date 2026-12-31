import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTestD1, type TestD1 } from "./helpers/d1";
import { postJson } from "./helpers/requests";

const state = vi.hoisted(() => ({ env: {} as Record<string, unknown> }));

vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: async () => ({ env: state.env }),
}));

const { POST: rsvp } = await import("../src/app/api/invite/rsvp/route");

const URL = "https://invite.ghawi.app/api/invite/rsvp";

type RsvpRow = { guest_id: number | null; name: string; attending: number; men: number; women: number; message: string };

describe("POST /api/invite/rsvp", () => {
  let db: TestD1;

  /** Replies open: the admin's "live" status, whatever the date. */
  const setConfig = (config: Record<string, unknown>) =>
    db.sqlite.prepare(`INSERT OR REPLACE INTO invite_data (invite, key, value) VALUES ('invite', 'config', ?1)`).run(JSON.stringify(config));

  const addGuest = (slug: string, name: string, parties: "men" | "women" | "both", honorific = "") =>
    Number(db.sqlite.prepare(`INSERT INTO invite_guests (slug, name, parties, honorific) VALUES (?1, ?2, ?3, ?4)`).run(slug, name, parties, honorific).lastInsertRowid);

  const reply = (body: unknown, ip?: string) => rsvp(postJson(URL, body, ip));
  const rows = () => db.rows<RsvpRow>(`SELECT guest_id, name, attending, men, women, message FROM invite_rsvps ORDER BY id`);

  beforeEach(() => {
    db = createTestD1();
    state.env = { CONTACT_DB: db };
    setConfig({ status: "live", rsvpOpen: true });
  });

  it("is closed once the day is over", async () => {
    setConfig({ startsAt: "2026-10-25T20:00", utcOffset: "+03:00", status: "auto" });
    addGuest("lina", "Lina", "women");
    const response = await reply({ slug: "lina", attending: true });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "closed" });
    expect(rows()).toHaveLength(0);
  });

  it("is closed when the admin turns replies off", async () => {
    setConfig({ status: "live", rsvpOpen: false });
    addGuest("lina", "Lina", "women");
    expect((await reply({ slug: "lina", attending: true })).status).toBe(403);
  });

  describe("a named guest", () => {
    it("records a yes for each party the invitation covers, under the guest's own name", async () => {
      const id = addGuest("abu-omar", "أبو عمر", "men", "السيد");
      const response = await reply({ slug: "abu-omar", attending: true, name: "someone else" });
      expect(response.status).toBe(200);
      expect(rows()).toEqual([{ guest_id: id, name: "السيد أبو عمر", attending: 1, men: 1, women: 0, message: "" }]);
    });

    it("covers both parties for a 'both' invitation", async () => {
      addGuest("family", "Family", "both");
      await reply({ slug: "family", attending: true });
      expect(rows()[0]).toMatchObject({ men: 1, women: 1 });
    });

    it("keeps one reply per guest, and a changed answer replaces it", async () => {
      addGuest("lina", "Lina", "women");
      await reply({ slug: "lina", attending: true });
      await reply({ slug: "lina", attending: false, message: "Sorry, travelling" });
      expect(rows()).toEqual([expect.objectContaining({ attending: 0, men: 0, women: 0, message: "Sorry, travelling" })]);
    });

    it("keeps a greeting only with a no", async () => {
      addGuest("lina", "Lina", "women");
      await reply({ slug: "lina", attending: true, message: "See you!" });
      expect(rows()[0].message).toBe("");
    });

    it("treats anything but true as a no", async () => {
      addGuest("lina", "Lina", "women");
      await reply({ slug: "lina", attending: "yes" });
      expect(rows()[0]).toMatchObject({ attending: 0, women: 0 });
    });

    it.each(["nobody", "admin", "../etc", 42])("refuses the unknown invite %s", async (slug) => {
      const response = await reply({ slug, attending: true });
      expect(response.status).toBe(404);
      expect(rows()).toHaveLength(0);
    });
  });

  describe("the general link", () => {
    it("needs a name", async () => {
      const response = await reply({ invite: "invite", slug: "general", attending: true, name: "   " });
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "need_name" });
    });

    it("adds a row per reply, covering both parties", async () => {
      await reply({ invite: "invite", slug: "general", attending: true, name: "Rami" });
      await reply({ invite: "invite", slug: "general", attending: true, name: "Rami" });
      expect(rows()).toHaveLength(2);
      expect(rows()[0]).toMatchObject({ guest_id: null, name: "Rami", men: 1, women: 1 });
    });

    it("allows eight replies an hour per IP", async () => {
      for (let i = 0; i < 8; i += 1) expect((await reply({ invite: "invite", slug: "general", attending: true, name: `Guest ${i}` })).status).toBe(200);
      const ninth = await reply({ invite: "invite", slug: "general", attending: true, name: "One more" });
      expect(ninth.status).toBe(429);
      expect((await reply({ invite: "invite", slug: "general", attending: true, name: "Elsewhere" }, "198.51.100.20")).status).toBe(200);
    });
  });

  it("marks only the places the invitation has", async () => {
    setConfig({ status: "live", rsvpOpen: true, events: { men: { enabled: false }, women: { enabled: true } } });
    addGuest("abu-omar", "أبو عمر", "men");
    await reply({ slug: "abu-omar", attending: true });
    await reply({ invite: "invite", slug: "general", attending: true, name: "Rami" });
    expect(rows().map((row) => [row.men, row.women])).toEqual([[0, 1], [0, 1]]);
  });

  it("keeps each invitation's replies to itself", async () => {
    db.sqlite.exec(`INSERT INTO invites (id, label) VALUES ('lina', 'Lina')`);
    db.sqlite.exec(`INSERT INTO invite_data (invite, key, value) VALUES ('lina', 'config', '{"status":"live"}')`);
    addGuest("haifa", "Haifa", "both");
    db.sqlite.exec(`UPDATE invite_guests SET invite = 'lina' WHERE slug = 'haifa'`);
    setConfig({ status: "live", rsvpOpen: false });
    // The guest's own invitation decides, whatever address the page was opened at.
    expect((await reply({ invite: "invite", slug: "haifa", attending: true })).status).toBe(200);
    expect((await reply({ invite: "lina", slug: "general", attending: true, name: "Rami" })).status).toBe(200);
    expect((await reply({ invite: "nobody", slug: "general", attending: true, name: "Rami" })).status).toBe(404);
    expect(db.rows(`SELECT invite FROM invite_rsvps`)).toEqual([{ invite: "lina" }, { invite: "lina" }]);
  });

  it("answers 503 without a database", async () => {
    state.env = {};
    expect((await reply({ invite: "invite", slug: "general", attending: true, name: "Rami" })).status).toBe(503);
  });
});
