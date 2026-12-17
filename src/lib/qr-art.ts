// The encoder alone (Kazuhiko Arase's, via the qrcode package): pure JS, no canvas or
// PNG writer, so it runs the same in the Worker, the browser and a Node script.
import { create } from "qrcode/lib/core/qrcode";

/*
 * A QR code drawn in the GH. identity, as an SVG string: rounded modules in
 * the ink, the three finder "eyes" in the accent, and the GH. mark on a plate
 * in the middle. With the mark the code uses error correction H (about 30% may
 * be covered); the plate covers about 6%, and the modules under it are left
 * out rather than half hidden, so every scanner reads it.
 *
 * Colours are plain strings, so a page can pass CSS variables and a print
 * script fixed hex values.
 */

export type QrArtColors = {
  /** The data modules. */
  ink: string;
  /** The finder eyes. */
  eye: string;
  /** Behind everything (the quiet zone too). */
  bg: string;
  /** The mark's G and dot, and its H; the plate behind it. */
  logo?: { g: string; h: string; dot: string; plate: string };
};

export type QrArtOptions = QrArtColors & {
  /** Quiet zone in modules (4 is the standard). */
  margin?: number;
  /** Rendered size attributes; the viewBox is always in modules. */
  size?: number;
  title?: string;
};

type Matrix = { size: number; dark: (row: number, col: number) => boolean };

export function qrMatrix(text: string, level: "M" | "Q" | "H" = "H"): Matrix {
  const qr = create(text, { errorCorrectionLevel: level });
  const { size, data } = qr.modules;
  return { size, dark: (row, col) => data[row * size + col] === 1 };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** A rounded rectangle path. */
function roundRect(x: number, y: number, w: number, h: number, r: number): string {
  const k = Math.min(r, w / 2, h / 2);
  return `M${r2(x + k)} ${r2(y)}H${r2(x + w - k)}A${r2(k)} ${r2(k)} 0 0 1 ${r2(x + w)} ${r2(y + k)}V${r2(y + h - k)}A${r2(k)} ${r2(k)} 0 0 1 ${r2(x + w - k)} ${r2(y + h)}H${r2(x + k)}A${r2(k)} ${r2(k)} 0 0 1 ${r2(x)} ${r2(y + h - k)}V${r2(y + k)}A${r2(k)} ${r2(k)} 0 0 1 ${r2(x + k)} ${r2(y)}Z`;
}

/** The GH. mark's paths (viewBox 0 0 240 120), as GH Store draws it. */
const MARK = {
  g: "M92 22H40L22 40V80L40 98H80V62H54",
  h: "M122 10V110M182 10V110M122 60H182",
  dot: "M212 86H224L230 92V104L224 110H212L206 104V92Z",
};

export function qrSvg(text: string, options: QrArtOptions): string {
  const { ink, eye, bg, logo, margin = 4, size, title } = options;
  const m = qrMatrix(text, logo ? "H" : "M");
  const n = m.size;
  const full = n + margin * 2;

  // The plate: about 30% of the code's width, 2:1 like the mark, centred on whole modules.
  let plate: { x: number; y: number; w: number; h: number } | null = null;
  if (logo) {
    let w = Math.round(n * 0.3);
    if ((n - w) % 2) w += 1;
    let h = Math.round(w * 0.56);
    if ((n - h) % 2) h += 1;
    plate = { x: (n - w) / 2, y: (n - h) / 2, w, h };
  }

  const inEye = (r: number, c: number) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  const underPlate = (r: number, c: number) =>
    plate !== null && c >= plate.x - 0.5 && c < plate.x + plate.w + 0.5 && r >= plate.y - 0.5 && r < plate.y + plate.h + 0.5;

  // Data modules: rounded squares a hair smaller than the cell, so they read as dots but stay solid.
  const inset = 0.06;
  const radius = 0.32;
  const modules: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!m.dark(r, c) || inEye(r, c) || underPlate(r, c)) continue;
      modules.push(roundRect(c + margin + inset, r + margin + inset, 1 - inset * 2, 1 - inset * 2, radius));
    }
  }

  // The eyes: a 7×7 ring and a 3×3 centre with softened corners. Rounder eyes look
  // nicer but some scanners (OpenCV's among them) stop finding them past about 1 module.
  const eyes = [
    [0, 0],
    [0, n - 7],
    [n - 7, 0],
  ].map(([r, c]) => {
    const x = c + margin;
    const y = r + margin;
    const ring = roundRect(x, y, 7, 7, 0.9) + roundRect(x + 1, y + 1, 5, 5, 0.6);
    const centre = roundRect(x + 2, y + 2, 3, 3, 0.4);
    return `<path d="${ring}" fill-rule="evenodd"/><path d="${centre}"/>`;
  });

  let mark = "";
  if (logo && plate) {
    const px = plate.x + margin;
    const py = plate.y + margin;
    // The mark fills the plate with a module of padding on each side.
    const pad = 1;
    const scale = Math.min((plate.w - pad * 2) / 240, (plate.h - pad * 2) / 120);
    const mw = 240 * scale;
    const mh = 120 * scale;
    const mx = px + (plate.w - mw) / 2;
    const my = py + (plate.h - mh) / 2;
    mark =
      `<path d="${roundRect(px, py, plate.w, plate.h, 1.6)}" fill="${logo.plate}"/>` +
      `<g transform="translate(${r2(mx)} ${r2(my)}) scale(${scale.toFixed(5)})">` +
      `<path d="${MARK.g}" fill="none" stroke="${logo.g}" stroke-width="24"/>` +
      `<path d="${MARK.h}" fill="none" stroke="${logo.h}" stroke-width="24"/>` +
      `<path d="${MARK.dot}" fill="${logo.dot}"/></g>`;
  }

  const dims = size ? ` width="${size}" height="${size}"` : "";
  const label = title ? `<title>${escapeXml(title)}</title>` : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}"${dims} shape-rendering="geometricPrecision" role="img">` +
    label +
    `<rect width="${full}" height="${full}" fill="${bg}"/>` +
    `<path d="${modules.join("")}" fill="${ink}"/>` +
    `<g fill="${eye}">${eyes.join("")}</g>` +
    mark +
    `</svg>`
  );
}

function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}
