import type { Box2D } from "./types";

/**
 * Claude rejects images over 5 MB, and Vercel rejects request bodies over 4.5 MB (the image is
 * sent as base64, ~4/3 of its size, plus the email and audit). 2.5 MB keeps every request under
 * both; a 2400px artwork re-encoded as JPEG is usually well below it.
 */
export const MAX_IMAGE_BYTES = 2.5 * 1024 * 1024;
export const DEFAULT_MAX_SIDE = 2400;

/** Decoded byte size of a base64 data URL (or raw base64). */
export function dataUrlBytes(dataUrl: string): number {
  const b64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

/** Read a File into a data URL, downscaling / re-encoding so the API payload stays under the size limit. */
export async function fileToDataUrl(file: File, maxSide = DEFAULT_MAX_SIDE): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error ?? new Error("Could not read the file."));
    r.readAsDataURL(file);
  });
  return downscaleDataUrl(raw, maxSide);
}

export async function downscaleDataUrl(dataUrl: string, maxSide = DEFAULT_MAX_SIDE, maxBytes = MAX_IMAGE_BYTES): Promise<string> {
  const img = await loadImage(dataUrl);
  let scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  if (scale === 1 && dataUrlBytes(dataUrl) <= maxBytes) return dataUrl;

  // Re-encode as JPEG, stepping quality and then size down until it fits.
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not process the image in this browser.");
  for (let attempt = 0; attempt < 8; attempt++) {
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    ctx.fillStyle = "#ffffff"; // JPEG has no alpha: paint transparent areas white, not black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.92, 0.85, 0.75]) {
      const out = canvas.toDataURL("image/jpeg", quality);
      if (dataUrlBytes(out) <= maxBytes) return out;
    }
    scale *= 0.8;
  }
  throw new Error("This image is too large to send to the AI, even after compressing it. Please export a smaller version.");
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read this image. The file may be corrupt or in an unsupported format."));
    img.src = src;
  });
}

export async function urlToDataUrl(url: string): Promise<string> {
  const blob = await (await fetch(url)).blob();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/** Validate / normalise a box_2d coming back from the model. */
export function normBox(b: unknown): Box2D | null {
  if (!Array.isArray(b) || b.length !== 4) return null;
  let n = b.map(Number);
  if (n.some((v) => !Number.isFinite(v))) return null;
  if (n.every((v) => v <= 1)) n = n.map((v) => v * 1000); // model returned 0-1 scale
  const [ymin, xmin, ymax, xmax] = n.map((v) => Math.max(0, Math.min(1000, v)));
  if (ymax <= ymin || xmax <= xmin) return null;
  return [ymin, xmin, ymax, xmax];
}
