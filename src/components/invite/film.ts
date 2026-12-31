/*
 * Films arrive whole before they move. The page never waits for one: its still
 * is there from the start, and when the film has come, however long that took,
 * it takes over without a stutter. One at a time, the one nearest the guest
 * first, so a slow connection isn't shared between things not yet looked at.
 */

type Waiting = { src: string; start: () => void };

const arrived = new Map<string, Promise<string | null>>();
const waiting: Waiting[] = [];
let busy = false;

function next() {
  if (busy) return;
  const job = waiting.shift();
  if (!job) return;
  busy = true;
  job.start();
}

/** Whether to spend a guest's data and battery on moving pictures at all. */
export function mayPlay(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return !connection?.saveData && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** An address the film plays from at once, all of it on the phone; null if it couldn't be had. */
export function film(src: string, first = false): Promise<string | null> {
  const known = arrived.get(src);
  if (known) {
    // Asked for again because it is on screen now: it goes ahead of the others.
    const place = waiting.findIndex((job) => job.src === src);
    if (place > 0) waiting.unshift(...waiting.splice(place, 1));
    return known;
  }
  const coming = new Promise<string | null>((resolve) => {
    const start = () =>
      void fetch(src, { priority: "low" } as RequestInit)
        .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(String(response.status)))))
        .then((blob) => resolve(URL.createObjectURL(blob)))
        .catch(() => {
          // A dropped connection isn't the last word: the next time it is near, it is asked for again.
          arrived.delete(src);
          resolve(null);
        })
        .finally(() => {
          busy = false;
          next();
        });
    if (first) waiting.unshift({ src, start });
    else waiting.push({ src, start });
  });
  arrived.set(src, coming);
  // After what the page itself needs.
  if (document.readyState === "complete") next();
  else window.addEventListener("load", next, { once: true });
  return coming;
}
