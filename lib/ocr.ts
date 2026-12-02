/**
 * Server-side text recognition (Tesseract, runs locally) used to pin findings and brief rows to
 * the exact place their text appears on the artwork. One worker is created and reused.
 * The English model is downloaded once and cached in .cache/tesseract (or the system temp
 * folder where the app folder is read-only, as on Vercel).
 */
import { mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Box2D } from "./types";

export interface OcrWord {
  /** Recognised text of one word */
  t: string;
  /** [ymin, xmin, ymax, xmax] on the 0-1000 scale, like box_2d */
  box: Box2D;
  /** block.paragraph.line, so neighbouring words on one line can be grouped */
  line: string;
  conf: number;
}

export interface OcrResult {
  width: number;
  height: number;
  words: OcrWord[];
}

type Worker = Awaited<ReturnType<typeof import("tesseract.js")["createWorker"]>>;
let workerPromise: Promise<Worker> | null = null;
let queue: Promise<unknown> = Promise.resolve();

/**
 * Where Tesseract keeps its language model. It only writes into a folder that exists, and fails
 * silently otherwise, so the folder is created here. Serverless hosts (Vercel, AWS Lambda) have a
 * read-only app folder: fall back to the system temp folder there.
 */
export function ocrCachePath(cwd = process.cwd(), tmp = os.tmpdir()): string {
  for (const dir of [path.join(cwd, ".cache", "tesseract"), path.join(tmp, "packbrief-tesseract")]) {
    try {
      mkdirSync(dir, { recursive: true });
      return dir;
    } catch {
      /* read-only: try the next one */
    }
  }
  return tmp;
}

async function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker, PSM } = await import("tesseract.js");
      const cachePath = ocrCachePath();
      const w = await createWorker("eng", 1, { cachePath });
      // Packaging is scattered text in many panels, not one column.
      await w.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, debug_file: "/dev/null" });
      return w;
    })().catch((e) => {
      workerPromise = null;
      throw e;
    });
  }
  return workerPromise;
}

/** Parse Tesseract TSV: level page_num block par line word left top width height conf text. */
export function parseTsv(tsv: string, minConf = 40): OcrResult {
  const rows = tsv.split("\n").map((l) => l.split("\t"));
  const page = rows.find((r) => r[0] === "1");
  const width = Number(page?.[8]) || 0;
  const height = Number(page?.[9]) || 0;
  if (!width || !height) return { width, height, words: [] };
  const words: OcrWord[] = [];
  for (const r of rows) {
    if (r[0] !== "5") continue;
    const t = (r[11] ?? "").trim();
    const conf = Number(r[10]);
    if (!t || conf < minConf || !/[a-z0-9%℮]/i.test(t)) continue;
    const [left, top, w, h] = [Number(r[6]), Number(r[7]), Number(r[8]), Number(r[9])];
    words.push({
      t,
      conf,
      line: `${r[2]}.${r[3]}.${r[4]}`,
      box: [Math.round((top / height) * 1000), Math.round((left / width) * 1000), Math.round(((top + h) / height) * 1000), Math.round(((left + w) / width) * 1000)],
    });
  }
  return { width, height, words };
}

/** Recognise text in an image (data URL or raw base64). Jobs run one at a time on the shared worker. */
export async function recognizeWords(image: string): Promise<OcrResult> {
  const b64 = image.replace(/^data:[^;]+;base64,/, "");
  const buf = Buffer.from(b64, "base64");
  const job = queue.then(async () => {
    const w = await getWorker();
    const { data } = await w.recognize(buf, {}, { tsv: true, text: false });
    return parseTsv(data.tsv ?? "");
  });
  queue = job.catch(() => undefined);
  return job;
}
