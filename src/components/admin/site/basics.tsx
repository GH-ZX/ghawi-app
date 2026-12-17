"use client";

import { useMemo } from "react";
import { AVAILABILITY, CASE_SLUGS, HERO_CHANNELS, SECTION_KEYS, type SiteContent } from "@/lib/content";
import { Field } from "./fields";
import { move } from "./shared";

/* Admin → Site → Basics: who, where, links, sections and availability. */

const SECTION_LABELS: Record<string, string> = {
  work: "Work",
  testimonials: "Testimonials",
  services: "Services",
  pricing: "Pricing",
  process: "Process",
  about: "About",
  contact: "Contact",
};

export function Basics({
  content,
  setContent,
  products,
  onResetAll,
}: {
  content: SiteContent;
  setContent: (update: (c: SiteContent | null) => SiteContent | null) => void;
  products: number;
  onResetAll: () => void;
}) {
  const { settings } = content;
  const patch = <K extends "profile" | "links" | "settings">(part: K, value: Partial<SiteContent[K]>) =>
    setContent((c) => (c ? { ...c, [part]: { ...c[part], ...value } } : c));

  const text = (part: "profile" | "links", key: string, label: string, hint?: string, dir: "ltr" | "rtl" = "ltr") => (
    <Field label={label} hint={hint}>
      <input
        className="input"
        dir={dir}
        value={(content[part] as unknown as Record<string, string>)[key] ?? ""}
        onChange={(event) => patch(part, { [key]: event.target.value } as never)}
      />
    </Field>
  );

  const sections = settings.sections;
  const moveSection = (from: number, to: number) => patch("settings", { sections: move(sections, from, to) });

  const order = useMemo(() => new Map(SECTION_KEYS.map((k, i) => [k, i])), []);

  return (
    <div className="sp__basics">
      <fieldset className="sp__set">
        <legend>You</legend>
        <div className="sp__grid">
          {text("profile", "name", "Name")}
          {text("profile", "nameAr", "Name in Arabic", undefined, "rtl")}
          {text("profile", "fullName", "Full name (CV)")}
          {text("profile", "fullNameAr", "Full name in Arabic (CV)", undefined, "rtl")}
          {text("profile", "email", "Email")}
          {text("profile", "whatsapp", "WhatsApp number", "As people should read it; the link keeps the digits.")}
          {text("profile", "telegram", "Telegram username", "Without the @.")}
          {text("profile", "instagram", "Instagram username", "Without the @. Empty hides it.")}
          {text("profile", "facebook", "Facebook", "Username or page link. Empty hides it.")}
          {text("profile", "shamcash", "ShamCash account", "The 32-character account number; /social shows it as a QR. Empty hides it.")}
          {text("profile", "github", "GitHub username")}
          {text("profile", "linkedin", "LinkedIn link")}
          {text("profile", "timeZone", "Time zone", "For the clock in the footer, e.g. Asia/Damascus.")}
        </div>
      </fieldset>

      <fieldset className="sp__set">
        <legend>GH Store links</legend>
        <div className="sp__grid">
          {text("links", "store", "Store website")}
          {text("links", "storeBot", "Store bot", "Shown in the hero as “Try my store bot”.")}
          {text("links", "storeChannel", "Store channel", "Empty hides the button.")}
          {text("links", "storeSource", "Source code", "Empty hides the button.")}
        </div>
        <p className="hint">GH Store has {products ? `${products} products` : "an unknown number of products"} on sale as of the last deploy.</p>
      </fieldset>

      <fieldset className="sp__set">
        <legend>Availability and the hero</legend>
        <div className="sp__grid">
          <Field label="Availability" hint="Colours the badge above the title; its words are under Hero → Status.">
            <select className="select" value={settings.availability} onChange={(event) => patch("settings", { availability: event.target.value as never })}>
              {AVAILABILITY.map((value) => (
                <option key={value} value={value}>
                  {value === "open" ? "Open (green)" : value === "limited" ? "Limited (amber)" : "Booked (red)"}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Second hero button" hint="Where “Message me…” goes. Its words are under Hero → Secondary.">
            <select className="select" value={settings.heroChannel} onChange={(event) => patch("settings", { heroChannel: event.target.value as never })}>
              {HERO_CHANNELS.map((value) => (
                <option key={value} value={value}>
                  {value === "telegram" ? "Telegram chat" : value === "whatsapp" ? "WhatsApp chat" : "The contact form"}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </fieldset>

      <fieldset className="sp__set">
        <legend>Sections</legend>
        <p className="hint sp__note">The order of the page after the hero. Hidden sections leave the page and the menu.</p>
        <ol className="sp__sections">
          {sections.map((section, index) => (
            <li key={section.id} className="sp__line">
              <label className="ivp__check">
                <input
                  type="checkbox"
                  checked={section.visible}
                  onChange={(event) =>
                    patch("settings", { sections: sections.map((s) => (s.id === section.id ? { ...s, visible: event.target.checked } : s)) })
                  }
                />
                {SECTION_LABELS[section.id] ?? section.id}
              </label>
              <span className="sp__item-actions">
                <button type="button" className="icon-btn press" aria-label="Move up" disabled={index === 0} onClick={() => moveSection(index, index - 1)}>
                  ↑
                </button>
                <button
                  type="button"
                  className="icon-btn press"
                  aria-label="Move down"
                  disabled={index === sections.length - 1}
                  onClick={() => moveSection(index, index + 1)}
                >
                  ↓
                </button>
              </span>
            </li>
          ))}
        </ol>
        <button
          type="button"
          className="btn btn--xs btn--ghost press"
          onClick={() => patch("settings", { sections: sections.slice().sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0)) })}
        >
          Default order
        </button>
      </fieldset>

      <fieldset className="sp__set">
        <legend>Extras</legend>
        <Field label="Tools strip under the hero" hint="Comma-separated. Empty hides the strip.">
          <textarea
            className="textarea sp__text"
            rows={3}
            dir="ltr"
            value={settings.stack.join(", ")}
            onChange={(event) => patch("settings", { stack: event.target.value.split(",").map((s) => s.trimStart()) })}
          />
        </Field>
        <label className="ivp__check sp__toggle">
          <input type="checkbox" checked={settings.looks} onChange={(event) => patch("settings", { looks: event.target.checked })} />
          Show GH Store&apos;s look picker in the footer
        </label>
        <Field label="Cloudflare Web Analytics token" hint="Optional, on top of Admin → Stats. From Cloudflare → Web Analytics → your site → the 32-character token.">
          <input className="input" dir="ltr" value={settings.beacon} onChange={(event) => patch("settings", { beacon: event.target.value.trim() })} />
        </Field>
      </fieldset>

      <fieldset className="sp__set sp__danger">
        <legend>Start over</legend>
        <p className="hint">Deletes every saved edit and goes back to the words built into the code.</p>
        <button type="button" className="btn btn--xs btn--danger-soft press" onClick={onResetAll}>
          Reset the whole site to defaults
        </button>
      </fieldset>

      <p className="hint">Case study pages: {CASE_SLUGS.map((slug) => `/en/work/${slug}`).join(" · ")}</p>
    </div>
  );
}
