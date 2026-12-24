import { colorsOf, storeTheme } from "@/lib/theme";

/**
 * trade.ghawi.app: GH Trader's private page. The bot runs on the home server and
 * sends its page's data here once a minute, so nothing on
 * that server is open to the internet. The latest copy of each part is kept in
 * D1 (`site_settings`, keys `trade:<part>`) and only the signed-in owner reads it.
 */
export const TRADE_PARTS = ["state", "bot", "extra", "backtest", "scenarios", "candles-BTCUSDT", "candles-ETHUSDT"] as const;
export type TradePart = (typeof TRADE_PARTS)[number];

const MAX_PART = 900_000; // Under D1's limit for one value.

export async function savePart(db: D1Database, part: TradePart | "control", value: unknown): Promise<void> {
  const text = JSON.stringify(value);
  if (text.length > MAX_PART) throw new Error(`trade: ${part} is too large`);
  await db
    .prepare(
      `INSERT INTO site_settings (key, value, updated_at) VALUES (?1, ?2, strftime('%Y-%m-%dT%H:%M:%fZ','now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .bind(`trade:${part}`, text)
    .run();
}

export async function loadPart(db: D1Database, part: TradePart | "control" | "ui"): Promise<unknown> {
  const row = await db.prepare(`SELECT value FROM site_settings WHERE key = ?1`).bind(`trade:${part}`).first<{ value: string }>();
  return row ? JSON.parse(row.value) : null;
}

/**
 * The app's own script, words and style. This repository is public and the app is not, so they are kept in D1
 * (key `trade:ui`), put there with the owner's Cloudflare login. A delivery from the home server cannot change them.
 */
export const TRADE_UI = { "app.js": "text/javascript", "text.js": "text/javascript", "app.css": "text/css" } as const;

/** The owner's latest pause order, in seconds since 1970. The server collects it with its next delivery. */
export type TradeControl = { paused: boolean; at: number };

/** Compares hashes, so neither the length nor a matching start of the secret shows in the time taken. */
export async function sameSecret(given: string, expected: string | undefined): Promise<boolean> {
  if (!expected || expected.length < 32) return false;
  const digest = async (text: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  const [a, b] = await Promise.all([digest(given), digest(expected)]);
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]!), 0) === 0;
}

/** ghawi.app's live colours, over the ones the app comes with. */
function themeCss(): string {
  const { light, dark } = colorsOf(storeTheme.preset);
  const pair = (name: string, key: "bg" | "surface" | "surface2" | "tile" | "dot" | "line" | "ink" | "muted" | "accent" | "accentInk" | "accentText") => `--${name}:light-dark(${light[key]},${dark[key]})`;
  const scheme = storeTheme.mode === "system" ? "light dark" : storeTheme.mode;
  return `:root{color-scheme:${scheme};${[pair("bg", "bg"), pair("surface", "surface"), pair("surface-2", "surface2"), pair("tile", "tile"), pair("dot", "dot"), pair("line", "line"), pair("ink", "ink"), pair("muted", "muted"), pair("accent", "accent"), pair("accent-ink", "accentInk"), pair("accent-text", "accentText")].join(";")}}`;
}

/** The app's page. Only its fonts and the open-source chart library are public files. */
export const tradeHtml = () => `<!DOCTYPE html>
<html lang="en" dir="ltr" data-api="/api/trade/">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<title>GH Trader</title>
<link rel="icon" href="/trade-ui/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/api/trade/ui/app.css">
<style>${themeCss()}</style>
</head>
<body>
<header class="top">
  <a class="brand" href="#desk" aria-label="GH Trader"><svg width="44" height="22" viewBox="0 0 240 120" aria-hidden="true"><path d="M92 22H40L22 40V80L40 98H80V62H54" fill="none" stroke="var(--accent-text)" stroke-width="24"/><path d="M122 10V110M182 10V110M122 60H182" fill="none" stroke="var(--ink)" stroke-width="24"/><path d="M212 86H224L230 92V104L224 110H212L206 104V92Z" fill="var(--dot)"/></svg><b>Trader</b></a>
  <nav id="nav"></nav>
  <span class="status" id="status"></span>
  <button id="lang" type="button"></button>
</header>
<main id="main"></main>
<footer id="foot"></footer>
<nav class="tabbar" id="tabs" aria-label="GH Trader"></nav>
<script src="/trade-ui/vendor/lightweight-charts-5.0.8.js"></script>
<script src="/api/trade/ui/text.js"></script>
<script src="/api/trade/ui/app.js"></script>
</body>
</html>`;
