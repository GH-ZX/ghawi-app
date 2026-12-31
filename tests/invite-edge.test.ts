import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTestD1, type TestD1 } from "./helpers/d1";
import { postJson } from "./helpers/requests";
import { answerGuest, type EdgeEnv } from "../src/lib/invite-edge";
import { DEFAULT_CONFIG, isGuestSlug } from "../src/lib/invite";
import { fillTemplateFor, prepareTemplate, REPLY_MARK, signTemplate, TEMPLATE_HEADER, TEMPLATE_SLUG, templateGuest } from "../src/lib/invite-template";

const SECRET = "test-session-secret-0123456789abcdef";

/** A page as Next.js writes one: the words in the HTML, and again in its data, in pieces. */
function nextPage(props: Record<string, unknown>, pieces = 1): string {
  const text = (value: unknown) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
  const data = JSON.stringify(props);
  const size = Math.ceil(data.length / pieces);
  const scripts = Array.from({ length: pieces }, (_, i) => {
    const push = JSON.stringify([1, data.slice(i * size, (i + 1) * size)]).replace(/[<>&\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
    return `<script>self.__next_f.push(${push})</script>`;
  });
  return `<html><head><title>إلى ${text(props.name)}</title></head><body><h1>${text(props.name)}</h1><a href="/${props.slug}">x</a>${scripts.join("")}</body></html>`;
}
/** What the browser reads back from the page's data. */
const dataOf = (html: string) =>
  JSON.parse(Array.from(html.matchAll(/__next_f\.push\((.*?)\)<\/script>/g), (m) => (JSON.parse(m[1]) as [number, string])[1]).join("")) as Record<string, string>;

describe("one drawn page for many guests", () => {
  const mark = { parties: "women", theme: null, note: "" } as const;
  const drawn = async (pieces = 1) => {
    const guest = (await templateGuest(SECRET, await signTemplate(SECRET, mark), "sero"))!;
    return prepareTemplate(nextPage({ name: guest.name, slug: guest.slug, reply: REPLY_MARK }, pieces));
  };

  it.each(["الآنسة هيفاء", `O'Neil & "Sons" <b>`, "back\\slash $& $1 {x}", "</script><script>alert(1)</script>", "سطر\u2028آخر", "ivGuestName0"])("reads the same as if drawn for %s", async (name) => {
    const reply = JSON.stringify({ attending: false, message: `مبروك "للعروسين"\n</script>` });
    const page = fillTemplateFor((await drawn())!, { name, slug: "haifa", reply });
    expect(page).toBe(nextPage({ name, slug: "haifa", reply }));
    expect(dataOf(page)).toEqual({ name, slug: "haifa", reply });
  });

  it("is refused when a mark was cut between two pieces of the data", async () => {
    const guest = (await templateGuest(SECRET, await signTemplate(SECRET, mark), "sero"))!;
    const html = nextPage({ name: guest.name, slug: guest.slug });
    const cut = html.replace(/(ivGuest)(Name0[^<]*<\/script>)/, '$1"])</script><script>self.__next_f.push([1,"$2');
    expect(prepareTemplate(cut)).toBeNull();
  });

  it("is drawn for the Worker only", async () => {
    const signed = await signTemplate(SECRET, { parties: "men", theme: "navy", note: "أهلاً. {اسم المدعو}" });
    expect(await templateGuest(SECRET, signed, "sero")).toMatchObject({ parties: "men", theme: "navy", note: "أهلاً. {اسم المدعو}", slug: TEMPLATE_SLUG });
    for (const header of [null, "", "plain", "x.y", signed.replace("men", "women"), `0${signed.slice(1)}x`, await signTemplate("other", mark)]) {
      expect(await templateGuest(SECRET, header, "sero")).toBeNull();
    }
    expect(await templateGuest(undefined, signed, "sero")).toBeNull();
    expect(isGuestSlug(TEMPLATE_SLUG)).toBe(false);
  });
});

describe("a guest's visit", () => {
  let db: TestD1;
  let env: EdgeEnv;
  let files: Map<string, { text: string; customMetadata?: Record<string, string> }>;
  /** The pages Next.js was asked for. */
  let drawn: string[];
  let broken: boolean;

  const open = (url: string, init?: RequestInit) => answerGuest(new Request(url, init), env, { waitUntil: () => undefined });
  const text = async (url: string) => (await open(url))!.text();
  const save = (patch: object, at: string) =>
    db.sqlite
      .prepare("INSERT INTO invite_data (invite, key, value, updated_at) VALUES ('sero', 'config', ?1, ?2) ON CONFLICT (invite, key) DO UPDATE SET value = ?1, updated_at = ?2")
      .run(JSON.stringify({ ...DEFAULT_CONFIG, status: "live", ...patch }), at);
  const addGuest = (slug: string, name: string, parties = "women", extra: { invite?: string; note?: string; theme?: string } = {}) =>
    db.sqlite
      .prepare("INSERT INTO invite_guests (slug, name, honorific, parties, invite, note, theme) VALUES (?1, ?2, '', ?3, ?4, ?5, ?6)")
      .run(slug, name, parties, extra.invite ?? "sero", extra.note ?? "", extra.theme ?? null);

  beforeEach(() => {
    db = createTestD1();
    db.sqlite.exec("INSERT OR IGNORE INTO invites (id, label) VALUES ('sero', 's'), ('lina', 'l')");
    files = new Map();
    drawn = [];
    broken = false;
    const near = new Map<string, string>();
    vi.stubGlobal("caches", {
      default: {
        match: async (key: Request) => (near.has(key.url) ? new Response(near.get(key.url)) : undefined),
        put: async (key: Request, response: Response) => void near.set(key.url, await response.text()),
      },
    });
    env = {
      CONTACT_DB: db,
      ADMIN_SESSION_SECRET: SECRET,
      CF_VERSION_METADATA: { id: "deploy-1" },
      INVITE_PHOTOS: {
        get: async (key: string) => {
          const file = files.get(key);
          return file ? { body: file.text, customMetadata: file.customMetadata, text: async () => file.text } : null;
        },
        list: async ({ prefix }: { prefix: string }) => ({ objects: [...files.keys()].filter((key) => key.startsWith(prefix)).map((key) => ({ key })) }),
        put: async (key: string, value: string, options?: { customMetadata?: Record<string, string> }) => void files.set(key, { text: value, ...options }),
      } as unknown as R2Bucket,
      WORKER_SELF_REFERENCE: {
        async fetch(request: Request) {
          drawn.push(request.url);
          if (broken) return new Response("error code: 1102", { status: 503 });
          const { pathname } = new URL(request.url);
          const guest = await templateGuest(SECRET, request.headers.get(TEMPLATE_HEADER), "sero");
          const known = pathname === "/" || pathname === "/dashboard" || pathname === "/p/lina" || guest;
          const row = db.sqlite.prepare("SELECT value FROM invite_data WHERE invite = 'sero'").get() as { value: string } | undefined;
          const groom = row ? (JSON.parse(row.value) as { groomShort: string }).groomShort : "";
          const props = { name: guest?.name ?? "", slug: guest?.slug ?? "general", reply: guest ? REPLY_MARK : "", parties: guest?.parties ?? "both", note: guest?.note ?? "", groom };
          return new Response(known ? nextPage(props) : "<html>missing</html>", { status: known ? 200 : 404, headers: { "content-type": "text/html; charset=utf-8" } });
        },
      },
    };
    save({}, "2026-12-01T00:00:00.000Z");
    addGuest("haifa", "هيفاء");
  });

  it("asks Next.js once, however many guests come", async () => {
    for (let i = 0; i < 50; i++) addGuest(`guest-${i}`, `ضيفة <${i}>`);
    const pages = await Promise.all(Array.from({ length: 50 }, (_, i) => text(`https://sero.ghawi.app/guest-${i}`)));
    pages.forEach((page, i) => expect(dataOf(page)).toMatchObject({ name: `ضيفة <${i}>`, slug: `guest-${i}`, reply: "", parties: "women" }));
    expect(drawn).toEqual([`https://sero.ghawi.app/${TEMPLATE_SLUG}`]);
  });

  it("keeps parties, looks and notes apart", async () => {
    addGuest("omar", "عمر", "men");
    addGuest("nour", "نور", "women", { note: "أهلاً بنور" });
    expect(dataOf(await text("https://sero.ghawi.app/haifa"))).toMatchObject({ name: "هيفاء", parties: "women", note: "" });
    expect(dataOf(await text("https://sero.ghawi.app/omar"))).toMatchObject({ name: "عمر", parties: "men", note: "" });
    expect(dataOf(await text("https://sero.ghawi.app/nour"))).toMatchObject({ name: "نور", parties: "women", note: "أهلاً بنور" });
    expect(dataOf(await text("https://sero.ghawi.app/haifa"))).toMatchObject({ name: "هيفاء", parties: "women", note: "" });
    expect(drawn).toHaveLength(3);
  });

  it("shows an edit on the next visit", async () => {
    expect(dataOf(await text("https://sero.ghawi.app/haifa")).groom).toBe("العريس");
    save({ groomShort: "سامر" }, "2026-12-01T00:00:01.000Z");
    expect(dataOf(await text("https://sero.ghawi.app/haifa")).groom).toBe("سامر");
    expect(dataOf(await text("https://sero.ghawi.app/")).groom).toBe("سامر");
    const before = drawn.length;
    const photo = (caption: string) =>
      db.sqlite.prepare("INSERT OR REPLACE INTO invite_photos (id, width, height, caption, audience, full_type, thumb_type, sort, invite, placement) VALUES ('p1', 4, 3, ?, 'all', 'image/webp', 'image/webp', 0, 'sero', 'both')").run(caption);
    photo("أولى");
    await text("https://sero.ghawi.app/");
    photo("ثانية");
    await text("https://sero.ghawi.app/");
    await text("https://sero.ghawi.app/");
    expect(drawn.length - before).toBe(2);
  });

  it("shows the reply a guest sent, without drawing again", async () => {
    await text("https://sero.ghawi.app/haifa");
    expect((await open("https://sero.ghawi.app/api/invite/rsvp", postJson("https://x.test", { slug: "haifa", attending: false, message: "مبروك" }) as RequestInit))!.status).toBe(200);
    expect(JSON.parse(dataOf(await text("https://sero.ghawi.app/haifa")).reply)).toEqual({ attending: false, message: "مبروك" });
    expect((await open("https://sero.ghawi.app/api/invite/open", postJson("https://x.test", { slug: "haifa" }) as RequestInit))!.status).toBe(204);
    expect(db.rows("SELECT open_count FROM invite_guests WHERE slug = 'haifa'")).toEqual([{ open_count: 1 }]);
    expect(drawn).toHaveLength(1);
  });

  it("gives way to the thank-you page once the day is over", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-13T12:00:00Z") });
    try {
      save({ status: "auto", startsAt: "2027-01-13T17:00", utcOffset: "+03:00" }, "2026-12-02T00:00:00.000Z");
      await text("https://sero.ghawi.app/haifa");
      vi.setSystemTime(new Date("2027-01-13T20:58:00Z"));
      await text("https://sero.ghawi.app/haifa");
      expect(drawn).toHaveLength(1);
      vi.setSystemTime(new Date("2027-01-13T21:00:30Z"));
      await text("https://sero.ghawi.app/haifa");
      expect(drawn).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("falls back on the page from before the edit, and never on another deploy's", async () => {
    await text("https://sero.ghawi.app/haifa");
    broken = true;
    save({ groomShort: "سامر" }, "2026-12-01T00:00:01.000Z");
    expect(dataOf(await text("https://sero.ghawi.app/haifa"))).toMatchObject({ name: "هيفاء", groom: "العريس" });
    broken = false;
    expect(dataOf(await text("https://sero.ghawi.app/haifa")).groom).toBe("سامر");
    broken = true;
    env.CF_VERSION_METADATA = { id: "deploy-2" };
    const shortly = (await open("https://sero.ghawi.app/haifa"))!;
    expect(shortly.status).toBe(503);
    expect(await shortly.text()).toContain('http-equiv="refresh"');
  });

  it("has the picture from before when a new one can't be drawn", async () => {
    files.set("og/sero/earlier.png", { text: "earlier" });
    broken = true;
    const picture = (await open("https://sero.ghawi.app/invite/sero/og.png?v=1"))!;
    expect([picture.status, picture.headers.get("cache-control"), await picture.text()]).toEqual([200, "no-store", "earlier"]);
    expect(drawn).toEqual(["https://sero.ghawi.app/invite/sero/og.png?v=1"]);
  });

  it("sends a link to its own invitation, and tells of one that isn't there", async () => {
    addGuest("old", "قديم", "both", { invite: "lina" });
    const moved = (await open("https://sero.ghawi.app/old"))!;
    expect([moved.status, moved.headers.get("location")]).toEqual([307, "https://invite.ghawi.app/p/lina/old"]);
    expect((await open("https://sero.ghawi.app/nobody"))!.status).toBe(404);
    expect((await open("https://invite.ghawi.app/p/nobody"))!.status).toBe(404);
    expect((await open("https://invite.ghawi.app/p/lina/"))).toBeNull();
    expect((await open("https://invite.ghawi.app/p/lina"))!.status).toBe(200);
  });

  it("leaves the editor's previews, a signed-in dashboard and the rest of the site to Next.js", async () => {
    const signed = { headers: { cookie: "ghawi_admin=x" } };
    for (const url of ["https://sero.ghawi.app/?preview=1", "https://sero.ghawi.app/edit", "https://sero.ghawi.app/robots.txt", "https://ghawi.app/", "https://ghawi.app/ar", "https://boti.ghawi.app/", "https://invite.ghawi.app/admin"]) {
      expect(await open(url), url).toBeNull();
    }
    expect(await open("https://invite.ghawi.app/dashboard", signed)).toBeNull();
    expect((await open("https://invite.ghawi.app/dashboard"))!.status).toBe(200);
    expect((await open("https://sero.ghawi.app/haifa", signed))!.status).toBe(200);
    expect((await open("https://sero.ghawi.app/haifa?fbclid=abc"))!.status).toBe(200);
  });

  it("serves a party's photo to its own guests only", async () => {
    const id = "0b9f6a52-1111-4222-8333-abcdefabcdef";
    db.sqlite.prepare("INSERT INTO invite_photos (id, width, height, caption, audience, full_type, thumb_type, sort, invite, placement) VALUES (?, 4, 3, '', 'women', 'image/webp', 'image/webp', 0, 'sero', 'both')").run(id);
    files.set(`photos/${id}/thumb`, { text: "photo" });
    addGuest("omar", "عمر", "men");
    const photo = (slug: string) => open(`https://sero.ghawi.app/api/invite/photo/${id}?s=thumb&slug=${slug}`);
    expect((await photo("haifa"))!.status).toBe(200);
    for (const slug of ["omar", "general", "nobody", TEMPLATE_SLUG]) expect((await photo(slug))!.status, slug).toBe(404);
    expect(await open(`https://sero.ghawi.app/api/invite/photo/${id}`, { headers: { cookie: "ghawi_admin=x" } })).toBeNull();
  });
});
