/*
 * Films arrive whole before they move. The page never waits for one: its still
 * is there from the start, and when the film has come, however long that took,
 * it takes over without a stutter. One at a time, the one nearest the guest
 * first, so a slow connection isn't shared between things not yet looked at.
 */

type Waiting = { src: string; start: () => void };
type Coming = { address: Promise<string | null>; wanted: number; stop: AbortController; here: boolean };

const films = new Map<string, Coming>();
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
  const known = films.get(src);
  if (known) {
    known.wanted += 1;
    // Asked for again because it is on screen now: it goes ahead of the others.
    const place = waiting.findIndex((job) => job.src === src);
    if (place > 0) waiting.unshift(...waiting.splice(place, 1));
    return known.address;
  }
  const stop = new AbortController();
  const address = new Promise<string | null>((resolve) => {
    const start = () =>
      void fetch(src, { priority: "low", signal: stop.signal } as RequestInit)
        .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(String(response.status)))))
        .then((blob) => {
          coming.here = true;
          resolve(URL.createObjectURL(blob));
        })
        .catch(() => {
          // A dropped connection isn't the last word: the next time it is near, it is asked for again.
          if (films.get(src) === coming) films.delete(src);
          resolve(null);
        })
        .finally(() => {
          busy = false;
          next();
        });
    if (first) waiting.unshift({ src, start });
    else waiting.push({ src, start });
  });
  const coming: Coming = { address, wanted: 1, stop, here: false };
  films.set(src, coming);
  // After what the page itself needs.
  if (document.readyState === "complete") next();
  else window.addEventListener("load", next, { once: true });
  return address;
}

/** No longer of use where it was asked for. If nothing else wants it and it is still on its way, it makes room for the next. */
export function letGo(src: string): void {
  const coming = films.get(src);
  if (!coming || --coming.wanted > 0 || coming.here) return;
  films.delete(src);
  const place = waiting.findIndex((job) => job.src === src);
  if (place >= 0) waiting.splice(place, 1);
  coming.stop.abort();
}
