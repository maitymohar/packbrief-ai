/**
 * Draw the brief onto the artwork: a numbered box for every change line (numbers match the
 * exported table) and a red "L" box for every locked element. Browser only (uses canvas).
 */
import type { Box2D } from "./types";

export interface MarkupItem {
  label: string; // "1", "2", "L1"
  box: Box2D | null;
  kind: "explicit" | "inferred" | "manual" | "locked";
  /** The AI's own box, not pinned to recognised text: drawn faint and marked "≈" (approximate). */
  approx?: boolean;
}

const COLORS: Record<MarkupItem["kind"], string> = {
  explicit: "#4f46e5",
  inferred: "#7c3aed",
  manual: "#0891b2",
  locked: "#dc2626",
};

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load the artwork image."));
    img.src = src;
  });
}

/** Returns a PNG data URL of the marked-up artwork. Items without a box are skipped. */
export async function renderMarkedArtwork(image: string, items: MarkupItem[]): Promise<string> {
  const img = await loadImage(image);
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not draw in this browser.");
  ctx.drawImage(img, 0, 0);

  const unit = Math.max(W, H) / 1000; // scale strokes and labels with the image
  const placed: { x: number; y: number }[] = [];
  // Draw locked first so change boxes sit on top.
  const ordered = [...items].sort((a, b) => (a.kind === "locked" ? -1 : 0) - (b.kind === "locked" ? -1 : 0));
  for (const it of ordered) {
    if (!it.box) continue;
    const [ymin, xmin, ymax, xmax] = it.box;
    const x = (xmin / 1000) * W;
    const y = (ymin / 1000) * H;
    const w = ((xmax - xmin) / 1000) * W;
    const h = ((ymax - ymin) / 1000) * H;
    const color = COLORS[it.kind];

    ctx.save();
    ctx.lineWidth = it.approx ? Math.max(1, 1.2 * unit) : Math.max(2, 2.5 * unit);
    ctx.strokeStyle = color;
    ctx.globalAlpha = it.approx ? 0.55 : 1;
    if (it.approx) ctx.setLineDash([2 * unit, 3 * unit]);
    else if (it.kind === "locked") ctx.setLineDash([6 * unit, 4 * unit]);
    if (!it.approx) {
      ctx.fillStyle = it.kind === "locked" ? "rgba(220,38,38,0.06)" : "rgba(79,70,229,0.08)";
      ctx.fillRect(x, y, w, h);
    }
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
    const label = it.approx ? `${it.label}≈` : it.label;

    // Label tag at the top-left corner, nudged down if another tag is already there.
    const font = Math.max(12, 13 * unit);
    ctx.font = `bold ${font}px Helvetica, Arial, sans-serif`;
    const tw = ctx.measureText(label).width + font * 0.8;
    const th = font * 1.4;
    const tx = Math.min(Math.max(0, x - 2), W - tw);
    let ty = Math.max(0, y - th);
    while (placed.some((p) => Math.abs(p.x - tx) < tw && Math.abs(p.y - ty) < th)) ty += th;
    placed.push({ x: tx, y: ty });
    ctx.fillStyle = color;
    ctx.globalAlpha = it.approx ? 0.7 : 1;
    ctx.beginPath();
    ctx.roundRect(tx, ty, tw, th, th / 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.textBaseline = "middle";
    ctx.fillText(label, tx + font * 0.4, ty + th / 2);
    ctx.globalAlpha = 1;
  }
  return canvas.toDataURL("image/png");
}

/** Items for a brief: change lines numbered 1..n in export order, then locked elements L1..n. */
export function briefMarkupItems(
  rows: { box_2d: Box2D | null; tag: string; manual?: boolean; box_source?: string }[],
  locked: { box_2d: Box2D | null; box_source?: string }[]
): MarkupItem[] {
  // Only mark boxes as approximate when text recognition pinned some others (so we know it ran).
  const anyPinned = [...rows, ...locked].some((x) => x.box_source === "ocr");
  const approx = (x: { box_source?: string }) => anyPinned && x.box_source !== "ocr";
  return [
    ...rows.map((r, i) => ({ label: `${i + 1}`, box: r.box_2d, approx: approx(r), kind: (r.manual ? "manual" : r.tag === "Inferred" ? "inferred" : "explicit") as MarkupItem["kind"] })),
    ...locked.map((l, i) => ({ label: `L${i + 1}`, box: l.box_2d, approx: approx(l), kind: "locked" as const })),
  ];
}
