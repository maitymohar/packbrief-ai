// Downloads Tesseract's English model into .cache/tesseract, so the Docker image ships with it
// and the first OCR request doesn't wait for a download. Run: node scripts/fetch-ocr-model.mjs
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { createWorker } from "tesseract.js";

const cachePath = path.join(process.cwd(), ".cache", "tesseract");
mkdirSync(cachePath, { recursive: true });
const worker = await createWorker("eng", 1, { cachePath });
await worker.terminate();
if (!existsSync(path.join(cachePath, "eng.traineddata"))) throw new Error("OCR model was not saved");
console.log("OCR model cached in .cache/tesseract");
