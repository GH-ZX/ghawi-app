"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { CheckIcon, CopyIcon, DownloadIcon, MoonIcon, ShareIcon, SunIcon } from "@/components/icons";
import { Track } from "@/components/site/track";
import { getEffectiveMode, setMode, subscribeTheme } from "@/lib/theme-client";
import { T, type Pair } from "./text";

type Lang = "ar" | "en";

const html = () => document.documentElement;
const readLang = (): Lang => (html().getAttribute("data-lang") === "en" ? "en" : "ar");

function subscribeLang(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(html(), { attributes: true, attributeFilter: ["data-lang"] });
  return () => observer.disconnect();
}

function useLang(): Lang {
  return useSyncExternalStore(subscribeLang, readLang, () => "ar");
}

/** The link rows' WhatsApp greeting follows the language on screen. */
function applyLang(lang: Lang) {
  const root = html();
  root.classList.add("theming");
  root.lang = lang;
  root.dir = lang === "ar" ? "rtl" : "ltr";
  root.setAttribute("data-lang", lang);
  document.querySelectorAll<HTMLAnchorElement>("a[data-href-ar]").forEach((a) => {
    const href = a.dataset[lang === "ar" ? "hrefAr" : "hrefEn"];
    if (href) a.href = href;
  });
  window.setTimeout(() => root.classList.remove("theming"), 420);
}

export function LangSwitch() {
  const lang = useLang();
  const other: Lang = lang === "ar" ? "en" : "ar";
  return (
    <button
      type="button"
      className="sl-round press"
      lang={other}
      onClick={() => {
        // The same cookie ghawi.app's own switch sets, so the choice follows the visitor there.
        document.cookie = `lang=${other}; path=/; max-age=31536000; samesite=lax`;
        applyLang(other);
      }}
      data-track="social-language"
    >
      <span aria-hidden="true">{other === "en" ? "EN" : "ع"}</span>
      <span className="sr-only">{other === "en" ? "English" : "العربية"}</span>
    </button>
  );
}

export function ModeSwitch({ toLight, toDark }: { toLight: Pair; toDark: Pair }) {
  const mode = useSyncExternalStore(subscribeTheme, getEffectiveMode, () => "light" as const);
  const next = mode === "dark" ? "light" : "dark";
  return (
    <button type="button" className="sl-round press" onClick={() => setMode(next)} data-track="social-mode">
      <span className="sl-round__icon" key={mode} aria-hidden="true">
        {mode === "dark" ? <SunIcon size={18} /> : <MoonIcon size={18} />}
      </span>
      <span className="sr-only">
        <T t={next === "light" ? toLight : toDark} />
      </span>
    </button>
  );
}

function useFlag(): [boolean, () => void] {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!on) return;
    const timer = window.setTimeout(() => setOn(false), 2000);
    return () => window.clearTimeout(timer);
  }, [on]);
  return [on, () => setOn(true)];
}

export function ShareButton({ share, shared, title }: { share: Pair; shared: Pair; title: Pair }) {
  const [done, flash] = useFlag();
  const lang = useLang();

  async function onClick() {
    // The page's own address, without the ?qr that marks a scan from the print.
    const url = `${location.origin}${location.pathname}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: title[lang], url });
        return;
      } catch (error) {
        if ((error as DOMException)?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      flash();
    } catch {
      // No share sheet and no clipboard: nothing more a button can do.
    }
  }

  return (
    <button type="button" className="sl-chip press" onClick={onClick} data-track="social-share" aria-live="polite">
      {done ? <CheckIcon size={17} /> : <ShareIcon size={17} />}
      <T t={done ? shared : share} />
    </button>
  );
}

/**
 * The on-screen code as a PNG the ShamCash app can pick from the gallery: the
 * SVG's CSS colours resolved to real ones, drawn at 1080px on white. On a
 * phone it goes to the share sheet (Save Image); elsewhere it downloads.
 */
async function qrPng(): Promise<Blob | null> {
  const svg = document.querySelector<SVGSVGElement>("#sl-pay-qr svg");
  if (!svg) return null;
  const style = getComputedStyle(svg);
  const markup = new XMLSerializer()
    .serializeToString(svg)
    .replace(/var\((--[\w-]+)\)/g, (_, name: string) => style.getPropertyValue(name).trim() || "#10131A");
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
  await image.decode();
  const size = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(image, 0, 0, size, size);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

export function PayActions({ address, copy, copied, saveQr }: { address: string; copy: Pair; copied: Pair; saveQr: Pair }) {
  const [done, flash] = useFlag();
  const [saving, setSaving] = useState(false);

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(address);
      flash();
    } catch {
      // The number is on screen to select by hand.
    }
  }

  async function onSave() {
    setSaving(true);
    try {
      const blob = await qrPng();
      if (!blob) return;
      const file = new File([blob], "GH-ShamCash.png", { type: "image/png" });
      const touch = window.matchMedia("(pointer: coarse)").matches;
      if (touch && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          return;
        } catch (error) {
          if ((error as DOMException)?.name === "AbortError") return;
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="sl-pay__actions">
      <button type="button" className="sl-btn sl-btn--accent press" onClick={onCopy} data-track="social-pay-copy" aria-live="polite">
        {done ? <CheckIcon size={17} /> : <CopyIcon size={17} />}
        <T t={done ? copied : copy} />
      </button>
      <button type="button" className="sl-btn press" onClick={onSave} disabled={saving} data-track="social-pay-save">
        <DownloadIcon size={17} />
        <T t={saveQr} />
      </button>
    </div>
  );
}

/**
 * Counts the visit for Admin → Stats: a scan of the printed code (it opens
 * /social?qr) as "/social/qr", anything else as "/social". The marker then
 * leaves the address bar, so a shared link doesn't count as a scan.
 */
// Read once per page load, before the marker is taken out of the address.
let scannedOnLoad: boolean | null = null;
function wasScanned() {
  if (scannedOnLoad === null) scannedOnLoad = new URLSearchParams(location.search).has("qr");
  return scannedOnLoad;
}
const noSubscribe = () => () => undefined;

export function SocialTrack() {
  const lang = useLang();
  const path = useSyncExternalStore(
    noSubscribe,
    () => (wasScanned() ? "/social/qr" : "/social"),
    () => null,
  );

  useEffect(() => {
    if (wasScanned()) {
      const params = new URLSearchParams(location.search);
      params.delete("qr");
      const query = params.toString();
      history.replaceState(history.state, "", `${location.pathname}${query ? `?${query}` : ""}${location.hash}`);
    }
    // The server rendered Arabic links; switch them if the visitor reads English.
    if (readLang() === "en") applyLang("en");
  }, []);

  return path ? <Track locale={lang} path={path} /> : null;
}
