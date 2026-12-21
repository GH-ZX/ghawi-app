"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalIcon } from "@/components/icons";
import type { SiteContent } from "@/lib/content";
import { Basics } from "./site/basics";
import { Node } from "./site/fields";
import { getIn, setIn, type Group, type Lang, type Path, type Status } from "./site/shared";

/*
 * Admin → Site. Every word, link and number on ghawi.app/en and /ar (and the
 * CV and case studies), both languages side by side. The fields are drawn
 * from the defaults' own shape, so anything the page shows can be edited here
 * and nothing here can break the page: the server reshapes every save.
 */

const GROUPS: Group[] = [
  { id: "meta", label: "Search & sharing", keys: ["meta", "person"], note: "The title and description Google and link previews show." },
  { id: "hero", label: "Hero", keys: ["hero"], note: "The first screen: the title, the status and the two buttons. The badge colour is under Basics → Availability. The lead, facts, proof line and small cards are saved but not shown." },
  { id: "work", label: "Work · GH Store", keys: ["work", "store"], note: "Glance is the wall of phones under the title: its order, names and lines. The doors are the coloured buttons on the GH Store panel. The home page shows the principles by title; their text is on the GH Store case study." },
  { id: "bot", label: "Work · client bot", keys: ["bot"] },
  { id: "projects", label: "Work · other", keys: ["projects"], note: "The home page shows the picture, name, title and first link. The body, points and button text are saved but not shown there." },
  { id: "cards", label: "Work · contact pages", keys: ["cards"], note: "One block in Work. Each picture is public/media/cards/<id>.webp: a desk card in a client page's theme, redrawn with your details, so no client name shows." },
  { id: "testimonials", label: "Testimonials", keys: ["testimonials"], note: "The section appears once there is at least one quote with a name." },
  { id: "services", label: "Services", keys: ["services"], note: "The page shows the names; the descriptions go to search engines." },
  { id: "pricing", label: "Pricing", keys: ["pricing"], note: "Leave a price empty and the section shows the quote line once, under its title." },
  { id: "process", label: "Process", keys: ["process"] },
  { id: "about", label: "About", keys: ["about"] },
  { id: "contact", label: "Contact & form", keys: ["contact"] },
  { id: "cases", label: "Case studies", keys: ["cases"] },
  { id: "social", label: "Social page", keys: ["social"], note: "ghawi.app/social. The handles and the ShamCash account are under Basics; a channel with no handle is hidden." },
  { id: "chrome", label: "Menus & footer", keys: ["nav", "ui", "footer"] },
];

/** The CV has its own editor with a live preview, on its own subdomain. */
const CV_BUILDER = process.env.NODE_ENV === "production" ? "https://cv.ghawi.app/edit" : "/resume/edit";

export function SitePanel() {
  const router = useRouter();
  const [content, setContent] = useState<SiteContent | null>(null);
  const [defaults, setDefaults] = useState<SiteContent | null>(null);
  const [saved, setSaved] = useState("");
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [products, setProducts] = useState(0);
  const [group, setGroup] = useState("basics");
  const [status, setStatus] = useState<Status>("loading");

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/admin/site/content", { signal: controller.signal, cache: "no-store" });
        if (response.status === 401) return router.refresh();
        if (!response.ok) throw new Error(String(response.status));
        const body = (await response.json()) as { content: SiteContent; defaults: SiteContent; updatedAt: string | null; products: number };
        setContent(body.content);
        setDefaults(body.defaults);
        setSaved(JSON.stringify(body.content));
        setUpdatedAt(body.updatedAt);
        setProducts(body.products);
        setStatus("idle");
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    })();
    return () => controller.abort();
  }, [router]);

  const dirty = content !== null && JSON.stringify(content) !== saved;

  // Leaving with unsaved edits asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save() {
    if (!content) return;
    setStatus("saving");
    try {
      const response = await fetch("/api/admin/site/content", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      if (response.status === 401) return router.refresh();
      if (!response.ok) throw new Error(String(response.status));
      const body = (await response.json()) as { content: SiteContent; updatedAt: string | null };
      setContent(body.content);
      setSaved(JSON.stringify(body.content));
      setUpdatedAt(body.updatedAt);
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }

  async function resetAll() {
    if (!window.confirm("Put every word on the site back to the built-in defaults? Your saved edits are deleted.")) return;
    setStatus("saving");
    try {
      const response = await fetch("/api/admin/site/content", { method: "DELETE" });
      if (!response.ok) throw new Error(String(response.status));
      const body = (await response.json()) as { content: SiteContent };
      setContent(body.content);
      setSaved(JSON.stringify(body.content));
      setUpdatedAt(null);
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }

  if (!content || !defaults) {
    return (
      <div className="empty">
        {status === "error" ? "Couldn't load the site's content. Refresh to try again." : <span className="spinner" aria-hidden="true" />}
      </div>
    );
  }

  const current = GROUPS.find((g) => g.id === group);

  /** Edit one language, or both at once (shared values and list shapes). */
  const write = (lang: Lang | "both", path: Path, value: unknown) =>
    setContent((c) => {
      if (!c) return c;
      if (lang === "both") return { ...c, en: setIn(c.en, path, value), ar: setIn(c.ar, path, value) };
      return { ...c, [lang]: setIn(c[lang], path, value) };
    });

  /** Lists stay parallel in both languages: add, move and remove happen in both. */
  const reshape = (path: Path, change: (list: unknown[]) => unknown[]) =>
    setContent((c) => {
      if (!c) return c;
      const next = (lang: Lang) => setIn(c[lang], path, change(((getIn(c[lang], path) as unknown[]) ?? []).slice()));
      return { ...c, en: next("en"), ar: next("ar") };
    });

  const resetGroup = () => {
    if (!current || !window.confirm(`Put “${current.label}” back to the defaults? (Saved only when you press Save.)`)) return;
    setContent((c) => {
      if (!c) return c;
      const en = { ...c.en };
      const ar = { ...c.ar };
      for (const key of current.keys) {
        (en as Record<string, unknown>)[key] = defaults.en[key];
        (ar as Record<string, unknown>)[key] = defaults.ar[key];
      }
      return { ...c, en, ar };
    });
  };

  return (
    <section className="sp" aria-labelledby="sp-title">
      <div className="theme-panel__head">
        <div>
          <h2 id="sp-title">Site content</h2>
          <p className="muted">
            Every word on ghawi.app, in English and Arabic. Saved changes are live within 30 seconds, no deploy.
            {updatedAt ? ` Last saved ${new Date(updatedAt).toLocaleString("en-GB")}.` : " Showing the built-in defaults."}
          </p>
        </div>
        <span className="sp__preview">
          <a className="btn btn--xs btn--ghost press" href="/en" target="_blank" rel="noopener noreferrer">
            /en <ExternalIcon size={13} />
          </a>
          <a className="btn btn--xs btn--ghost press" href="/ar" target="_blank" rel="noopener noreferrer">
            /ar <ExternalIcon size={13} />
          </a>
          <a className="btn btn--xs press" href={CV_BUILDER} target="_blank" rel="noopener noreferrer">
            CV builder <ExternalIcon size={13} />
          </a>
        </span>
      </div>

      <div className="sp__layout">
        <nav className="sp__groups" aria-label="Parts of the site">
          <button type="button" className="press" aria-pressed={group === "basics"} onClick={() => setGroup("basics")}>
            Basics
          </button>
          {GROUPS.map((g) => (
            <button key={g.id} type="button" className="press" aria-pressed={group === g.id} onClick={() => setGroup(g.id)}>
              {g.label}
            </button>
          ))}
        </nav>

        <div className="sp__body">
          {group === "basics" ? (
            <Basics content={content} setContent={setContent} products={products} onResetAll={resetAll} />
          ) : current ? (
            <>
              <div className="sp__group-head">
                <h3>{current.label}</h3>
                <button type="button" className="btn btn--xs btn--ghost press" onClick={resetGroup}>
                  Reset to defaults
                </button>
              </div>
              {current.note ? <p className="muted small sp__note">{current.note}</p> : null}
              {current.keys.map((key) => (
                <Node
                  key={key}
                  path={[key]}
                  model={defaults.en[key]}
                  en={content.en[key]}
                  ar={content.ar[key]}
                  content={content}
                  write={write}
                  reshape={reshape}
                  depth={0}
                />
              ))}
            </>
          ) : null}
        </div>
      </div>

      <div className="ivp__savebar" data-dirty={dirty || undefined}>
        <span className="muted small" role="status">
          {status === "saving"
            ? "Saving…"
            : status === "saved" && !dirty
              ? "Saved · live within 30 s"
              : status === "error"
                ? "Couldn't save. Check your connection and try again."
                : dirty
                  ? "Unsaved changes"
                  : "Everything saved"}
        </span>
        <span className="sp__save-actions">
          <button type="button" className="btn btn--xs btn--ghost press" disabled={!dirty} onClick={() => setContent(JSON.parse(saved) as SiteContent)}>
            Discard
          </button>
          <button type="button" className="btn btn--sm press" disabled={!dirty || status === "saving"} onClick={save}>
            Save
          </button>
        </span>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ *
 *  The generic editor: one node of the dictionary, both languages
 * ------------------------------------------------------------------ */

