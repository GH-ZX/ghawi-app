"use client";

import type { ReactNode } from "react";
import type { SiteContent } from "@/lib/content";
import { itemTemplate } from "@/lib/site-content";
import { HINTS, LOCKED, SHARED, humanize, isPlain, move, optionsFor, type Lang, type Path } from "./shared";

/* Admin → Site: the editors drawn from the content's own shape — text pairs, toggles, lists, groups. */

export type NodeProps = {
  path: Path;
  model: unknown;
  en: unknown;
  ar: unknown;
  content: SiteContent;
  write: (lang: Lang | "both", path: Path, value: unknown) => void;
  reshape: (path: Path, change: (list: unknown[]) => unknown[]) => void;
  depth: number;
};

export function keyOf(path: Path): string {
  for (let i = path.length - 1; i >= 0; i -= 1) if (typeof path[i] === "string") return path[i] as string;
  return "";
}

/** "value" is shared in the topic and budget lists (machine words), per-language elsewhere. */
export function isShared(path: Path): boolean {
  const key = keyOf(path);
  if (key === "value") {
    const list = path.filter((p) => typeof p === "string").slice(-2, -1)[0];
    return SHARED.has(`value:${list}`);
  }
  // A channel's id is a channel, not words.
  if (key === "id" && path[0] === "contact") return true;
  return SHARED.has(key);
}

export function Node(props: NodeProps) {
  const { path, model } = props;
  if (typeof model === "string") return <TextPair {...props} />;
  if (typeof model === "boolean") return <Toggle {...props} />;
  if (Array.isArray(model)) return <List {...props} />;
  if (isPlain(model)) return <Group {...props} />;
  return <p className="muted small">Not editable: {path.join(".")}</p>;
}

export function Group({ path, model, en, ar, content, write, reshape, depth }: NodeProps) {
  const record = model as Record<string, unknown>;
  const label = typeof path[path.length - 1] === "string" ? humanize(String(path[path.length - 1])) : "";
  const children = Object.keys(record).map((key) => (
    <Node
      key={key}
      path={[...path, key]}
      model={record[key]}
      en={(en as Record<string, unknown> | undefined)?.[key]}
      ar={(ar as Record<string, unknown> | undefined)?.[key]}
      content={content}
      write={write}
      reshape={reshape}
      depth={depth + 1}
    />
  ));
  if (depth === 0 || typeof path[path.length - 1] === "number") return <div className="sp__fields">{children}</div>;
  return (
    <fieldset className="sp__set">
      <legend>{label}</legend>
      <div className="sp__fields">{children}</div>
    </fieldset>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="sp__field">
      <span className="field__label">{label}</span>
      {children}
      {hint ? <span className="hint">{hint}</span> : null}
    </div>
  );
}

export function TextPair({ path, model, en, ar, content, write }: NodeProps) {
  const key = keyOf(path);
  const label = typeof path[path.length - 1] === "number" ? `#${Number(path[path.length - 1]) + 1}` : humanize(key);
  const long = String(model).length > 80 || ["body", "lead", "description", "quote", "summary", "challenge", "result", "blurb"].includes(key);
  const hint = HINTS[key === "proof" && path[0] === "hero" ? "proof_hero" : key];
  const enValue = typeof en === "string" ? en : "";
  const arValue = typeof ar === "string" ? ar : "";

  if (LOCKED.has(key) && !(key === "id" && path[0] === "contact")) {
    return (
      <Field label={label} hint="Fixed: the page's address and media depend on it.">
        <code className="sp__locked">{enValue}</code>
      </Field>
    );
  }

  if (isShared(path)) {
    const options = optionsFor(key, path, content);
    return (
      <Field label={label} hint={hint}>
        {options ? (
          <select className="select" value={enValue} onChange={(event) => write("both", path, event.target.value)}>
            {options.includes(enValue) ? null : <option value={enValue}>{enValue || "—"}</option>}
            {options.map((option) => (
              <option key={option} value={option}>
                {option || "— none —"}
              </option>
            ))}
          </select>
        ) : (
          <input className="input" dir="ltr" value={enValue} onChange={(event) => write("both", path, event.target.value)} />
        )}
      </Field>
    );
  }

  const input = (lang: Lang, value: string) =>
    long ? (
      <textarea
        className="textarea sp__text"
        dir={lang === "ar" ? "rtl" : "ltr"}
        lang={lang}
        rows={Math.min(8, Math.max(2, Math.ceil(value.length / 70)))}
        value={value}
        onChange={(event) => write(lang, path, event.target.value)}
      />
    ) : (
      <input className="input" dir={lang === "ar" ? "rtl" : "ltr"} lang={lang} value={value} onChange={(event) => write(lang, path, event.target.value)} />
    );

  return (
    <Field label={label} hint={hint}>
      <div className="sp__pair">
        <label className="sp__lang">
          <span>EN</span>
          {input("en", enValue)}
        </label>
        <label className="sp__lang">
          <span>ع</span>
          {input("ar", arValue)}
        </label>
      </div>
    </Field>
  );
}

export function Toggle({ path, en, write }: NodeProps) {
  return (
    <label className="ivp__check sp__toggle">
      <input type="checkbox" checked={en === true} onChange={(event) => write("both", path, event.target.checked)} />
      {humanize(keyOf(path))}
    </label>
  );
}

/** A short title for a list item's card, from its first telling field. */
export function titleOf(item: unknown): string {
  if (typeof item === "string") return item;
  if (!isPlain(item)) return "";
  for (const key of ["name", "title", "role", "label", "group", "quote", "slug", "value"]) {
    const value = item[key];
    if (typeof value === "string" && value.trim()) return value.length > 70 ? `${value.slice(0, 70)}…` : value;
  }
  return "";
}

export function List({ path, model, en, ar, content, write, reshape, depth }: NodeProps) {
  const enList = Array.isArray(en) ? en : [];
  const arList = Array.isArray(ar) ? ar : [];
  const count = Math.max(enList.length, arList.length);
  const template = itemTemplate(path.join("."), model as unknown[]);
  const key = keyOf(path);
  const locked = key === "projects" || key === "items" && path[0] === "cases";

  const controls = (index: number) => (
    <span className="sp__item-actions">
      <button type="button" className="icon-btn press" aria-label="Move up" disabled={index === 0} onClick={() => reshape(path, (list) => move(list, index, index - 1))}>
        ↑
      </button>
      <button type="button" className="icon-btn press" aria-label="Move down" disabled={index === count - 1} onClick={() => reshape(path, (list) => move(list, index, index + 1))}>
        ↓
      </button>
      {locked ? null : (
        <button
          type="button"
          className="icon-btn press sp__remove"
          aria-label="Remove"
          onClick={() => {
            if (window.confirm("Remove this item in both languages?")) reshape(path, (list) => list.filter((_, i) => i !== index));
          }}
        >
          ×
        </button>
      )}
    </span>
  );

  const add = locked ? null : (
    <button type="button" className="btn btn--xs btn--soft press sp__add" onClick={() => reshape(path, (list) => [...list, structuredClone(template)])}>
      + Add {typeof template === "string" ? "line" : "item"}
    </button>
  );

  // A list of plain lines: one row per line, both languages side by side.
  if (typeof template === "string") {
    const shared = isShared(path);
    return (
      <fieldset className="sp__set">
        <legend>{humanize(key)}</legend>
        <div className="sp__lines">
          {Array.from({ length: count }, (_, index) => (
            <div key={index} className="sp__line">
              {shared ? (
                <input className="input" dir="ltr" value={String(enList[index] ?? "")} onChange={(event) => write("both", [...path, index], event.target.value)} />
              ) : (
                <div className="sp__pair">
                  <input className="input" lang="en" value={String(enList[index] ?? "")} onChange={(event) => write("en", [...path, index], event.target.value)} />
                  <input className="input" dir="rtl" lang="ar" value={String(arList[index] ?? "")} onChange={(event) => write("ar", [...path, index], event.target.value)} />
                </div>
              )}
              {controls(index)}
            </div>
          ))}
          {add}
        </div>
      </fieldset>
    );
  }

  // A list of records: one card per item, folded to its title.
  return (
    <fieldset className="sp__set">
      <legend>
        {humanize(key)} <span className="muted small">· {count}</span>
      </legend>
      <div className="sp__items">
        {count === 0 ? <p className="muted small">Nothing yet.</p> : null}
        {Array.from({ length: count }, (_, index) => (
          <details key={index} className="sp__item">
            <summary>
              <span className="sp__item-title">
                <span className="num muted">{index + 1}.</span> {titleOf(enList[index]) || titleOf(arList[index]) || "New item"}
              </span>
              {controls(index)}
            </summary>
            <Node
              path={[...path, index]}
              model={(model as unknown[])[index] ?? template}
              en={enList[index]}
              ar={arList[index]}
              content={content}
              write={write}
              reshape={reshape}
              depth={depth + 1}
            />
          </details>
        ))}
        {add}
      </div>
    </fieldset>
  );
}
