import { createRequire } from "node:module";
const { chromium } = createRequire("/tmp/pw/")("playwright-core");
const b = await chromium.launch({ channel: "chrome", args: ["--host-resolver-rules=MAP invite.ghawi.app:443 127.0.0.1:8443", "--autoplay-policy=document-user-activation-required"] });
const H = "https://invite.ghawi.app";
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true, locale: "ar", ignoreHTTPSErrors: true };
const out = async (page, name, o = {}) => { const s = (await page.screenshot({ type: "jpeg", quality: 66, ...o })).toString("base64"); console.log(`@@BEGIN ${name}`); for (let i = 0; i < s.length; i += 4000) console.log(`@@${s.slice(i, i + 4000)}`); console.log(`@@END ${name}`); };
const watch = (page, tag) => {
  page.on("pageerror", (e) => console.log("PAGEERROR", tag, String(e).slice(0, 400)));
  page.on("console", (m) => m.type() === "error" && console.log("CONSOLE", tag, m.text().slice(0, 300)));
  page.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", tag, r.status(), r.url().slice(0, 140)); });
};
const step = async (name, f) => { try { await f(); console.log("OK", name); } catch (e) { console.log("FAIL", name, String(e.stack).slice(0, 600)); } };

// The editor, on a wide screen and on a phone.
const desk = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: "ar", ignoreHTTPSErrors: true });
const ed = await desk.newPage(); watch(ed, "editor");
await step("sign in", async () => { await ed.goto(`${H}/dashboard`); await ed.fill('[name="username"]', "ahmedgh"); await ed.fill('[name="password"]', process.env.SHOT_PASS); await ed.click('button[type="submit"]'); await ed.locator(".ivp__invite", { hasText: "sero.ghawi.app" }).getByRole("button", { name: "تعديل" }).click({ timeout: 15000 }); await ed.locator(".ivp__studio").waitFor(); });
const api = `${H}/api/admin/invite/config?invite=sero`;
const ask = (method, url, body) => ed.evaluate(async ([method, url, body]) => { const r = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : {}, body }); return { status: r.status, body: await r.json() }; }, [method, url, body]);
const load = async () => (await ask("GET", api)).body.config;
const save = async (config) => { const r = await ask("PUT", api, JSON.stringify({ config })); if (r.status !== 200) throw new Error("save " + r.status); };
const base = await load();
const sec = (p, title) => p.locator("details.ivp__sec", { has: p.locator("summary strong", { hasText: title }) });

const lib = await import("../src/lib/invite-looks.ts"); const fs = await import("node:fs"); fs.writeFileSync("shots/st.ts", fs.readFileSync("src/lib/invite-style.ts", "utf8").replace("@/lib/invite-looks", "../src/lib/invite-looks.ts")); const st = await import("./st.ts");
const auth = await desk.storageState();
const live = async (tag, dark = false) => { const ctx = await b.newContext({ ...phone, deviceScaleFactor: 1, storageState: auth }); if (dark) await ctx.addInitScript(() => localStorage.setItem("iv-mode", "dark")); const p = await ctx.newPage(); watch(p, tag); await p.goto(`${H}/p/sero?preview=1&live=1`, { waitUntil: "load" }); await p.waitForSelector(".iv[data-instant]"); await p.waitForTimeout(900); return p; };
const put = async (p, style, more = {}) => { await p.evaluate((config) => window.postMessage({ type: "iv-config", config }, location.origin), { ...base, ...more, style: { ...st.DEFAULT_STYLE, ...style } }); await p.waitForTimeout(350); };
const at = async (p, sel, y = 0) => { await p.evaluate(([sel, y]) => scrollTo({ top: document.querySelector(sel).getBoundingClientRect().top + scrollY - y, behavior: "instant" }), [sel, y]); await p.waitForTimeout(250); };
const clip = (h, y = 0) => ({ clip: { x: 0, y, width: 390, height: h }, quality: 80 });
await save({ ...base, blessingEnabled: true, style: { ...st.DEFAULT_STYLE, main: "#0a5c5a", trim: "#c99a2e", frame: "floral", joiner: "rings", divider: "leaf" } });
await Promise.all([false, true].map((dark) => step("envelope " + dark, async () => { const ctx = await b.newContext({ ...phone, deviceScaleFactor: 1 }); if (dark) await ctx.addInitScript(() => localStorage.setItem("iv-mode", "dark")); const page = await ctx.newPage(); await page.goto(H + "/p/sero"); await page.waitForSelector(".env-screen", { timeout: 15000 }); await page.waitForTimeout(1500); await out(page, dark ? "env-dark" : "env-light"); await page.touchscreen.tap(195, 420); await page.waitForTimeout(1500); await out(page, dark ? "env-dark-open" : "env-light-open"); })));
await b.close();
