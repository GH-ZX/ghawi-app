"use client";

import { useEffect } from "react";

/**
 * The page's motion, in one place. The markup is complete without it: only what
 * is still below the screen when this runs is set waiting, so nothing flashes
 * and a visitor without scripts, or with reduced motion, sees the finished page.
 *
 * - [data-move]   goes "wait" → "in" once, when it scrolls into view.
 * - [data-count]  inside it counts up from zero to the number it already shows.
 * - [data-scroll] carries --p, 0 as its top enters the screen to 1 as it leaves.
 */
export function Motion() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const moving = [...document.querySelectorAll<HTMLElement>("[data-move]")].filter(
      (el) => el.getBoundingClientRect().top > window.innerHeight * 0.85,
    );
    moving.forEach((el) => (el.dataset.move = "wait"));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          observer.unobserve(target);
          (target as HTMLElement).dataset.move = "in";
          target.querySelectorAll<HTMLElement>("[data-count]").forEach(countUp);
        }
      },
      { rootMargin: "0px 0px -18% 0px" },
    );
    moving.forEach((el) => observer.observe(el));

    const scrolling = [...document.querySelectorAll<HTMLElement>("[data-scroll]")];
    let frame = 0;
    const update = () => {
      frame = 0;
      for (const el of scrolling) {
        const { top, height } = el.getBoundingClientRect();
        if (top > window.innerHeight * 1.2 || top + height < -200) continue;
        const p = (window.innerHeight - top) / (window.innerHeight + height);
        el.style.setProperty("--p", Math.min(1, Math.max(0, p)).toFixed(4));
      }
    };
    const queue = () => {
      frame ||= requestAnimationFrame(update);
    };
    // A stuck panel counts as on screen even when the next one covers it, so the
    // browser won't scroll to a link focused inside it. Bring its panel back.
    const uncover = (event: FocusEvent) => {
      const link = event.target as HTMLElement;
      const panel = link.closest<HTMLElement>(".panel");
      const next = panel?.nextElementSibling;
      if (panel && next && link.matches(":focus-visible") && next.getBoundingClientRect().top < link.getBoundingClientRect().bottom) {
        panel.previousElementSibling?.scrollIntoView({ behavior: "instant" });
      }
    };
    document.addEventListener("focusin", uncover);
    update();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      document.removeEventListener("focusin", uncover);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      moving.forEach((el) => (el.dataset.move = "in"));
    };
  }, []);
  return null;
}

/** "230+" runs 0+ … 230+: only the digits move, whatever is written around them. */
function countUp(el: HTMLElement) {
  const text = el.textContent ?? "";
  const target = Number(text.match(/\d+/)?.[0]);
  if (!target) return;
  const start = performance.now();
  const length = target > 20 ? 1400 : 700;
  const step = (now: number) => {
    const t = Math.min(1, Math.max(0, (now - start) / length));
    el.textContent = t < 1 ? text.replace(/\d+/, String(Math.round(target * (1 - (1 - t) ** 3)))) : text;
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
