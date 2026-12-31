/*
 * Pictures prepared in the editor's browser before they are uploaded: a logo
 * freed of its flat background, a link picture cut to the preview's shape.
 */

type Rgb = [number, number, number];

async function draw(file: Blob, longSide: number): Promise<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("decode");
  }
  const scale = Math.min(1, longSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("decode");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return { canvas, ctx };
}

/** The one colour all round the edge of an opaque picture, or null when there isn't one. */
export function flatBackground(data: Uint8ClampedArray, width: number, height: number): Rgb | null {
  const edge: number[] = [];
  for (let x = 0; x < width; x += 1) edge.push(x, (height - 1) * width + x);
  for (let y = 0; y < height; y += 1) edge.push(y * width, y * width + width - 1);
  if (edge.some((i) => data[i * 4 + 3] < 250)) return null;
  const median = (channel: number) => edge.map((i) => data[i * 4 + channel]).sort((a, b) => a - b)[edge.length >> 1];
  const bg: Rgb = [median(0), median(1), median(2)];
  const near = edge.filter((i) => bg.every((v, c) => Math.abs(data[i * 4 + c] - v) < 26)).length;
  return near / edge.length > 0.94 ? bg : null;
}

/** Turns the background colour transparent, in place, keeping soft edges soft and clean of it. */
export function removeBackground(data: Uint8ClampedArray, bg: Rgb): void {
  for (let i = 0; i < data.length; i += 4) {
    const distance = Math.max(Math.abs(data[i] - bg[0]), Math.abs(data[i + 1] - bg[1]), Math.abs(data[i + 2] - bg[2]));
    const alpha = Math.min(1, Math.max(0, (distance - 14) / 80));
    if (alpha > 0) for (let c = 0; c < 3; c += 1) data[i + c] = (data[i + c] - bg[c] * (1 - alpha)) / alpha;
    data[i + 3] = Math.round(data[i + 3] * alpha);
  }
}

/** Cuts away the empty margins, so the logo fills the place it is given. */
function trim(canvas: HTMLCanvasElement, data: Uint8ClampedArray): HTMLCanvasElement {
  const { width, height } = canvas;
  let [x0, y0, x1, y1] = [width, height, -1, -1];
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1)
      if (data[(y * width + x) * 4 + 3] > 24) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  if (x1 < x0) return canvas;
  const out = document.createElement("canvas");
  out.width = x1 - x0 + 1;
  out.height = y1 - y0 + 1;
  out.getContext("2d")?.drawImage(canvas, -x0, -y0);
  return out;
}

const readAsDataUrl = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("decode"));
    reader.readAsDataURL(file);
  });

/** What the server accepts for one picture, as a data: URL. */
const MAX_CHARS = 800_000;

export type PreparedLogo = { dataUrl: string; tint: boolean };

/**
 * A logo ready to upload: an SVG as it is, a picture as a PNG with its flat
 * background gone. `tint` is false when a solid picture remains, whose shape
 * would come out as a filled block.
 */
export async function prepareLogo(file: File): Promise<PreparedLogo> {
  if (file.type === "image/svg+xml") {
    const dataUrl = await readAsDataUrl(file);
    if (dataUrl.length > MAX_CHARS) throw new Error("too_large");
    return { dataUrl, tint: true };
  }
  for (const side of [900, 600, 400]) {
    const { canvas, ctx } = await draw(file, side);
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const bg = flatBackground(image.data, canvas.width, canvas.height);
    if (bg) {
      removeBackground(image.data, bg);
      ctx.putImageData(image, 0, 0);
    }
    let clear = 0;
    for (let i = 3; i < image.data.length; i += 4) if (image.data[i] < 128) clear += 1;
    const tint = clear / (image.data.length / 4) > 0.08;
    const dataUrl = trim(canvas, image.data).toDataURL("image/png");
    if (dataUrl.length <= MAX_CHARS) return { dataUrl, tint };
  }
  throw new Error("too_large");
}

/** A link picture cut to the 1200 × 630 that WhatsApp and Telegram show. */
export async function prepareShare(file: File): Promise<string> {
  const { canvas } = await draw(file, 2400);
  const out = document.createElement("canvas");
  out.width = 1200;
  out.height = 630;
  const scale = Math.max(1200 / canvas.width, 630 / canvas.height);
  const [w, h] = [canvas.width * scale, canvas.height * scale];
  const ctx = out.getContext("2d");
  if (!ctx) throw new Error("decode");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 1200, 630);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, (1200 - w) / 2, (630 - h) / 2, w, h);
  return out.toDataURL("image/jpeg", 0.86);
}

const toBlob = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("decode"))), "image/jpeg", quality));

/** A picture to lie behind the page: big enough for a tall phone, light enough for its connection. */
export async function prepareBackground(file: File): Promise<Blob> {
  const { canvas } = await draw(file, 1800);
  return toBlob(canvas, 0.8);
}

/** A video's first moment, which stands in for it until it moves, and how long it is. */
export async function firstFrame(file: File): Promise<{ still: Blob; seconds: number }> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  try {
    const ready = new Promise<void>((resolve, reject) => {
      video.onseeked = () => resolve();
      video.onerror = () => reject(new Error("decode_video"));
      // The very first frame is often black, or not painted yet on a phone.
      video.onloadeddata = () => (video.currentTime = Math.min(0.1, (video.duration || 1) / 2));
      window.setTimeout(() => reject(new Error("decode_video")), 15_000);
    });
    video.src = url;
    video.load();
    await ready;
    const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    return { still: await toBlob(canvas, 0.78), seconds: video.duration };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
