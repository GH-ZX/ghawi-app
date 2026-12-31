import { existsSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTestD1, type TestD1 } from "./helpers/d1";

const state = vi.hoisted(() => ({ env: {} as Record<string, unknown>, cookies: new Map<string, string>() }));
vi.mock("@opennextjs/cloudflare", () => ({ getCloudflareContext: async () => ({ env: state.env }) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => (state.cookies.has(name) ? { name, value: state.cookies.get(name)! } : undefined) }) }));

const { ADMIN_COOKIE, createSessionToken } = await import("../src/lib/admin-auth");
const { DEFAULT_CONFIG, sanitizeConfig } = await import("../src/lib/invite");
const { applySet, backdropSrc, hasLook, inkOf, isBackdrop, isFilm, LOOK_KEYS, LOOK_SETS, lookFor, NO_LOOK, READY_BACKDROPS } = await import("../src/lib/invite-looks");
const { mediaFile } = await import("../src/lib/invite-public");
const media = await import("../src/app/api/admin/invite/media/route");

const SECRET = "test-session-secret-0123456789abcdef";
const VIDEO = "sero/v-00000000-0000-4000-8000-000000000001";
const PHOTO = "sero/i-00000000-0000-4000-8000-000000000002";

describe("looks", () => {
  it("gives each ready film an ink of its own, and nothing else one", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync(join(__dirname, "..", "src/styles/invite.css"), "utf8");
    for (const bg of READY_BACKDROPS) expect(Boolean(inkOf(bg)) && css.includes(`[data-ink="${bg}"]`), bg).toBe(isFilm(bg));
    for (const bg of ["", "plain", VIDEO]) expect(inkOf(bg)).toBeUndefined();
  });

  it("are nothing at all on an invitation saved before them", () => {
    const { looks, entrance } = sanitizeConfig({ groomShort: "سامر" });
    expect(LOOK_KEYS.some((key) => hasLook(looks[key]))).toBe(false);
    expect(entrance).toEqual({ kind: "envelope", bg: "" });
    expect(sanitizeConfig(JSON.parse(JSON.stringify(DEFAULT_CONFIG)))).toEqual(DEFAULT_CONFIG);
  });

  it("keep what is known and drop the rest", () => {
    const { looks } = sanitizeConfig({
      looks: {
        hero: { theme: "navy", mode: "dark", bg: VIDEO, shade: 140, card: false },
        words: { theme: "x", mode: "x", bg: "https://elsewhere.test/a.mp4", shade: "a", card: "yes" },
        notes: { bg: "sero/../secret", card: true },
        other: { bg: "silk" },
      },
    });
    expect(looks.hero).toEqual({ theme: "navy", mode: "dark", bg: VIDEO, shade: 90, card: false });
    expect(looks.words).toEqual(NO_LOOK);
    expect(looks.notes).toEqual({ ...NO_LOOK, card: true });
    expect(Object.keys(looks)).toEqual([...LOOK_KEYS]);
  });

  it("open with a film only where there is one", () => {
    expect(sanitizeConfig({ entrance: { kind: "film", bg: VIDEO } }).entrance).toEqual({ kind: "film", bg: VIDEO });
    for (const bg of ["", PHOTO, "silk", "x"]) expect(sanitizeConfig({ entrance: { kind: "film", bg } }).entrance).toEqual({ kind: "envelope", bg: "" });
  });

  it("have a file for every ready background", () => {
    for (const bg of READY_BACKDROPS) {
      const { film, still } = backdropSrc(bg);
      expect(Boolean(film)).toBe(isFilm(bg));
      for (const file of [film, still]) if (file) expect(existsSync(join(__dirname, "..", "public", file)), file).toBe(true);
    }
  });

  it("come in sets that survive saving, and never take the place of somebody's own file", () => {
    for (const set of LOOK_SETS) {
      const looks = applySet({ ...DEFAULT_CONFIG.looks, hero: lookFor("hero", VIDEO, DEFAULT_CONFIG.looks.hero) }, set);
      expect(looks.hero).toMatchObject({ bg: VIDEO, mode: "dark", card: false });
      expect(sanitizeConfig({ looks }).looks).toEqual(looks);
      for (const key of LOOK_KEYS) expect(isBackdrop(looks[key].bg)).toBe(true);
    }
  });
});

describe("uploaded backgrounds", () => {
  let db: TestD1;
  let files: Map<string, { body: ArrayBuffer; type: string }>;
  const url = (query: string) => `https://invite.ghawi.app/api/admin/invite/media?invite=sero${query}`;
  const put = async (type: string, query = "", size = 10) => {
    const response = await media.PUT(new Request(url(query), { method: "PUT", headers: { "Content-Type": type }, body: new Uint8Array(size) }));
    return { status: response.status, ...((await response.json()) as { file?: { ref: string }; error?: string }) };
  };
  const remove = async (ref: string) => (await media.DELETE(new Request(url(`&ref=${ref}`), { method: "DELETE" }))).status;

  beforeEach(async () => {
    db = createTestD1();
    db.sqlite.exec("INSERT OR IGNORE INTO invites (id, label) VALUES ('sero', 's'), ('lina', 'l')");
    files = new Map();
    const bucket = {
      put: async (key: string, body: ArrayBuffer, { httpMetadata }: { httpMetadata: { contentType: string } }) => void files.set(key, { body, type: httpMetadata.contentType }),
      get: async (key: string) => {
        const file = files.get(key);
        return file ? { body: file.body, size: file.body.byteLength, httpMetadata: { contentType: file.type }, range: { offset: 0, length: 4 } } : null;
      },
      list: async ({ prefix }: { prefix: string }) => ({ objects: [...files].filter(([key]) => key.startsWith(prefix)).map(([key, f], i) => ({ key, size: f.body.byteLength, uploaded: new Date(i) })) }),
      delete: async (keys: string[]) => keys.forEach((key) => files.delete(key)),
    };
    state.env = { CONTACT_DB: db, ADMIN_SESSION_SECRET: SECRET, INVITE_PHOTOS: bucket };
    state.cookies.clear();
  });
  const signIn = async () => state.cookies.set(ADMIN_COOKIE, await createSessionToken(SECRET, "admin"));

  it("are for whoever may edit the invitation", async () => {
    expect((await put("video/mp4")).status).toBe(401);
    expect(await remove(VIDEO)).toBe(401);
    expect(files.size).toBe(0);
  });

  it("are kept with a video's still beside it, and served in pieces", async () => {
    await signIn();
    const { file } = await put("video/mp4");
    expect(isFilm(file!.ref)).toBe(true);
    expect((await put("image/jpeg", `&still=${file!.ref}`)).status).toBe(200);
    const list = (await (await media.GET(new Request(url("")))).json()) as { files: { ref: string }[] };
    expect(list.files.map((f) => f.ref)).toEqual([file!.ref]);

    const bucket = (state.env as { INVITE_PHOTOS: R2Bucket }).INVITE_PHOTOS;
    const ask = (ref: string, query = "", headers = {}) => mediaFile(bucket, ref, new Request(`https://x.test/api/invite/media/${ref}${query}`, { headers }));
    const piece = await ask(file!.ref, "", { Range: "bytes=0-3" });
    expect([piece.status, piece.headers.get("Content-Type"), piece.headers.get("Content-Range")]).toEqual([206, "video/mp4", "bytes 0-3/10"]);
    expect((await ask(file!.ref, "?still=1")).headers.get("Content-Type")).toBe("image/jpeg");
    for (const ref of [PHOTO, "", "sero/../photos/1/full", "sero/v-1"]) expect((await ask(ref)).status).toBe(404);
  });

  it("are pictures and videos only, and a still belongs to a video of the same invitation", async () => {
    await signIn();
    for (const type of ["text/html", "image/svg+xml", ""]) expect((await put(type)).error).toBe("bad_type");
    expect((await put("image/jpeg", "&still=lina/v-00000000-0000-4000-8000-000000000001")).error).toBe("bad_ref");
    expect((await put("image/jpeg", `&still=${PHOTO}`)).error).toBe("bad_ref");
    expect((await put("image/jpeg", "", 4 * 1024 * 1024 + 1)).error).toBe("too_large");
    expect(files.size).toBe(0);
  });

  it("can't be deleted while an invitation shows them, a copy included", async () => {
    await signIn();
    const { file } = await put("image/jpeg");
    db.sqlite.prepare("INSERT INTO invite_data (invite, key, value) VALUES ('lina', 'config', ?1)").run(JSON.stringify({ looks: { hero: { bg: file!.ref } } }));
    expect(await remove(file!.ref)).toBe(409);
    db.sqlite.exec("DELETE FROM invite_data WHERE invite = 'lina'");
    expect(await remove(file!.ref)).toBe(200);
    expect(files.size).toBe(0);
    expect(await remove("lina/i-00000000-0000-4000-8000-000000000002")).toBe(404);
  });
});
