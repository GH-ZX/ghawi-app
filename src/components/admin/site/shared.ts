import type { Dictionary, SiteContent } from "@/lib/content";
import { CHANNEL_IDS, ICON_NAMES, PROOF_ANCHORS } from "@/lib/content";

/* Admin → Site: the types and helpers the editor's pieces share. */

export type Status = "loading" | "idle" | "saving" | "saved" | "error";
export type Path = (string | number)[];
export type Lang = "en" | "ar";

export type DictKey = keyof Dictionary;
export type Group = { id: string; label: string; keys: DictKey[]; note?: string };

/** Values that are the same in both languages: edited once, written to both. */
export const SHARED = new Set(["icon", "topic", "proof", "href", "url", "stack", "id", "slug", "value:budgets", "value:topics"]);

/** Fixed by the code (media folders, page addresses): shown, not edited. */
export const LOCKED = new Set(["id", "slug"]);

export const HINTS: Record<string, string> = {
  titleAccent: "Must appear word for word in the title; it is set in colour.",
  proof: "Where the service's title links to: the work that proves it. Empty: no link.",
  topic: "The form topic this button picks (a value from Contact → Topics).",
  price: "Shown after “From”. Empty shows the quote line.",
  whatsappText: "Typed into WhatsApp for the visitor when they open the chat.",
  status: "The badge above the title. Its colour is under Basics → Availability.",
  proof_hero: "One line of proof above the title.",
  value: "{products} becomes GH Store's live product count.",
  href: "A section on the page: #gh-store, #store-bot or #storefront.",
  period: "Free text, e.g. 2026 – Present.",
  org: "Leave empty to keep the organisation private.",
};

export const humanize = (key: string) =>
  key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (c) => c.toUpperCase())
    .replace(/\bcv\b/i, "CV")
    .replace(/\bcta\b/i, "Button");

export const isPlain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

/* ------------------------------------------------------------------ *
 *  Immutable updates by path
 * ------------------------------------------------------------------ */

export function setIn<T>(root: T, path: Path, value: unknown): T {
  if (!path.length) return value as T;
  const [head, ...rest] = path;
  if (Array.isArray(root)) {
    const copy = root.slice();
    copy[head as number] = setIn(copy[head as number], rest, value);
    return copy as T;
  }
  const record = (root ?? {}) as Record<string, unknown>;
  return { ...record, [head]: setIn(record[head as string], rest, value) } as T;
}

export function getIn(root: unknown, path: Path): unknown {
  return path.reduce<unknown>((node, key) => (node == null ? undefined : (node as Record<string | number, unknown>)[key]), root);
}

/** The options a shared choice offers, by key. */
export function optionsFor(key: string, path: Path, content: SiteContent): string[] | null {
  if (key === "icon") return [...ICON_NAMES];
  if (key === "topic") return ["", ...content.en.contact.form.topics.map((t) => t.value)];
  if (key === "proof") return [...PROOF_ANCHORS];
  if (key === "href" && path[0] === "work") return PROOF_ANCHORS.filter(Boolean);
  if (key === "id" && path[0] === "contact") return [...CHANNEL_IDS];
  return null;
}

/* ------------------------------------------------------------------ */

export function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list;
  const copy = list.slice();
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

/* ------------------------------------------------------------------ *
 *  Basics: who, where, and how the page is put together
 * ------------------------------------------------------------------ */
