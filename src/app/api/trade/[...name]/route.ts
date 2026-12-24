import { cookies } from "next/headers";
import { ADMIN_COOKIE, type AdminEnv, getEnv, isAuthenticated } from "@/lib/admin-server";
import { loadPart, sameSecret, savePart, TRADE_PARTS, TRADE_UI, type TradeControl, type TradePart } from "@/lib/trade";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ name: string[] }> };
type TradeEnv = AdminEnv & { TRADE_PUSH_SECRET?: string; TRADE_MEDIA?: R2Bucket };

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const isPart = (name: string): name is TradePart => (TRADE_PARTS as readonly string[]).includes(name);

/** A lesson's video or its picture, in the pieces a player asks for. Safari plays nothing without them. */
async function media(request: Request, bucket: R2Bucket | undefined, file: string) {
  const type = /^lesson-\d{1,2}\.(mp4|jpg)$/.exec(file)?.[1];
  const object = type && bucket ? await bucket.get(file, { range: request.headers }) : null;
  if (!object || !("body" in object)) return json({ error: "not_found" }, 404);
  const headers = new Headers({
    "Content-Type": type === "mp4" ? "video/mp4" : "image/jpeg",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
  });
  const range = object.range as { offset?: number; length?: number } | undefined;
  const offset = range?.offset ?? 0;
  const length = range?.length ?? object.size - offset;
  headers.set("Content-Length", String(length));
  if (!request.headers.has("Range")) return new Response(object.body, { headers });
  headers.set("Content-Range", `bytes ${offset}-${offset + length - 1}/${object.size}`);
  return new Response(object.body, { status: 206, headers });
}

/** The owner's reads: /state, /bot, /backtest, /candles/<coin>, and /scenario, one chart at random. */
export async function GET(request: Request, { params }: Context) {
  const env = ((await getEnv()) ?? {}) as TradeEnv;
  if (!(await isAuthenticated((await cookies()).get(ADMIN_COOKIE)?.value, env))) return json({ error: "unauthorized" }, 401);
  const path = (await params).name;
  if (path[0] === "media") return media(request, env.TRADE_MEDIA, path.slice(1).join("/"));
  if (!env.CONTACT_DB) return json({ error: "unavailable" }, 503);

  if (path[0] === "ui") {
    const file = path.slice(1).join("/");
    const files = (await loadPart(env.CONTACT_DB, "ui")) as Record<string, string> | null;
    if (!Object.hasOwn(TRADE_UI, file) || !files?.[file]) return json({ error: "not_found" }, 404);
    const type = TRADE_UI[file as keyof typeof TRADE_UI];
    return new Response(files[file], { headers: { "Content-Type": `${type}; charset=utf-8`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  }
  const name = path.join("-");
  if (name === "scenario") {
    const all = (await loadPart(env.CONTACT_DB, "scenarios")) as unknown[] | null;
    return all?.length ? json(all[Math.floor(Math.random() * all.length)]) : json({ error: "no_data" }, 503);
  }
  if (!isPart(name)) return json({ error: "not_found" }, 404);
  const value = await loadPart(env.CONTACT_DB, name);
  if (value === null) return json({ error: "no_data" }, 503);
  if (name === "bot") {
    // Its age is counted from now, so a server that stops sending shows as not responding.
    const { bot } = value as { bot: { at: string; age_s: number } | null };
    if (bot) bot.age_s = (Date.now() - Date.parse(bot.at)) / 1000;
  }
  if (name === "extra") {
    // An order given here shows at once, before the server has collected it.
    const extra = value as { control?: TradeControl };
    const order = (await loadPart(env.CONTACT_DB, "control")) as TradeControl | null;
    if (order && order.at > (extra.control?.at ?? 0)) extra.control = order;
  }
  return json(value);
}

/** The owner's pause switch. The header cannot be sent from another site without its permission. */
async function setControl(request: Request, env: TradeEnv) {
  if (!(await isAuthenticated((await cookies()).get(ADMIN_COOKIE)?.value, env))) return json({ error: "unauthorized" }, 401);
  if (request.headers.get("x-gh-trader") !== "1") return json({ error: "forbidden" }, 403);
  if (!env.CONTACT_DB) return json({ error: "unavailable" }, 503);
  const body = (await request.json().catch(() => null)) as { paused?: unknown } | null;
  if (typeof body?.paused !== "boolean") return json({ error: "invalid" }, 400);
  const control: TradeControl = { paused: body.paused, at: Date.now() / 1000 };
  await savePart(env.CONTACT_DB, "control", control);
  return json(control);
}

/** /control from the owner, or /push: the server's delivery with the shared secret, answered with the pause order. */
export async function POST(request: Request, { params }: Context) {
  const name = (await params).name.join("/");
  const env = ((await getEnv()) ?? {}) as TradeEnv;
  if (name === "control") return setControl(request, env);
  if (name !== "push") return json({ error: "not_found" }, 404);
  const given = (request.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!(await sameSecret(given, env.TRADE_PUSH_SECRET))) return json({ error: "unauthorized" }, 401);
  if (!env.CONTACT_DB) return json({ error: "unavailable" }, 503);

  let parts: Record<string, unknown>;
  try {
    parts = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const names = Object.keys(parts ?? {}).filter(isPart);
  for (const part of names) await savePart(env.CONTACT_DB, part, parts[part]);
  return json({ ok: true, saved: names.length, control: await loadPart(env.CONTACT_DB, "control") });
}
