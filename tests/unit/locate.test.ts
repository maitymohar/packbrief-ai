import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { recognizeWords, type OcrResult } from "@/lib/ocr";
import { findText, pinAudit, pinLocked, pinRows, tokens } from "@/lib/locate";
import { buildMockBrief, MOCK_AUDIT } from "@/lib/demo/mock";
import { EL, toBox, type DemoElementId } from "@/lib/demo/layout";
import type { Box2D, BriefRow } from "@/lib/types";

let ocr: OcrResult;
beforeAll(async () => {
  const png = fs.readFileSync(path.join(process.cwd(), "public/demo/dancing-fish-artwork.png"));
  ocr = await recognizeWords("data:image/png;base64," + png.toString("base64"));
}, 120_000);

const inside = (b: Box2D, id: DemoElementId) => {
  const t = toBox(EL[id]);
  const cy = (b[0] + b[2]) / 2;
  const cx = (b[1] + b[3]) / 2;
  return cy >= t[0] && cy <= t[2] && cx >= t[1] && cx <= t[3];
};

describe("tokens", () => {
  it("folds OCR look-alikes", () => {
    expect(tokens("1L ℮")).toEqual(tokens("iL e"));
    expect(tokens("500g")).toEqual(tokens("5OOg"));
  });
});

describe("text recognition on the demo artwork", () => {
  it("reads the words with their positions", () => {
    expect(ocr.width).toBe(1800);
    expect(ocr.words.length).toBeGreaterThan(150);
    expect(findText(ocr.words, "This pack contains approx. 11 servings of 45g").length).toBeGreaterThan(0);
  });

  it("pins the demo brief rows inside the real elements", () => {
    const brief = buildMockBrief({ conflicts: { C1: { choice: "450g" } }, missing: {} });
    // Throw the exact boxes away: pinning must find them from text alone.
    const rows = brief.rows.map((r) => ({ ...r, box_2d: null }));
    const pinned = pinRows(rows, ocr.words);
    const where = (el: string) => pinned.find((r) => r.element === el)!;
    expect(where("Servings per pack").box_source).toBe("ocr");
    expect(inside(where("Servings per pack").box_2d!, "backServings")).toBe(true);
    expect(inside(where("Front-of-pack strapline").box_2d!, "frontFamilyClaimSpace")).toBe(true);
    expect(inside(where("Barcode").box_2d!, "backBarcode")).toBe(true);
    const pinnedShare = pinned.filter((r) => r.box_source === "ocr").length / pinned.filter((r) => !/not present/i.test(r.current_value)).length;
    expect(pinnedShare).toBeGreaterThanOrEqual(0.6);
  });

  it("gives two rows with the same text different places (Front and Back net weight)", () => {
    const row = (id: string): BriefRow => ({ id, element: "Net weight", current_value: "500g e", new_value: "450g e", location: "", panel: "", reason: "", tag: "Explicit", source: "", box_2d: [500, 500, 700, 700] });
    const [a, b] = pinRows([row("R1"), row("R2")], ocr.words);
    expect(a.box_source).toBe("ocr");
    expect(b.box_source).toBe("ocr");
    const onFront = (x: BriefRow) => inside(x.box_2d!, "frontNetWeight");
    const onBack = (x: BriefRow) => inside(x.box_2d!, "backNetWeight");
    expect((onFront(a) && onBack(b)) || (onBack(a) && onFront(b))).toBe(true);
  });

  it("pins locked elements and audit findings by their quoted text", () => {
    const locked = pinLocked(buildMockBrief({ conflicts: {}, missing: {} }).locked_elements.map((l) => ({ ...l, box_2d: null })), ocr.words);
    expect(locked.filter((l) => l.box_source === "ocr").length).toBeGreaterThanOrEqual(3);
    const audit = pinAudit({ conflicts: MOCK_AUDIT.conflicts.map((c) => ({ ...c, box_2d: null })), hidden_impacts: MOCK_AUDIT.hidden_impacts.map((h) => ({ ...h, box_2d: null })) }, ocr.words);
    const h1 = audit.hidden_impacts.find((h) => h.id === "H1")!; // quotes "approx. 11 servings of 45g"
    expect(h1.box_source).toBe("ocr");
    expect(inside(h1.box_2d!, "backServings")).toBe(true);
  });

  it("leaves items it can't find alone", () => {
    const row: BriefRow = { id: "X", element: "Warning", current_value: "(not present)", new_value: "x", location: "", panel: "", reason: "", tag: "Inferred", source: "", box_2d: [1, 2, 3, 4] };
    expect(pinRows([row], ocr.words)[0].box_2d).toEqual([1, 2, 3, 4]);
  });
});

describe("ocrCachePath", () => {
  it("uses .cache/tesseract in a writable app folder, and the temp folder when it is read-only", async () => {
    const { mkdtempSync, chmodSync, existsSync } = await import("node:fs");
    const os = await import("node:os");
    const path = await import("node:path");
    const { ocrCachePath } = await import("@/lib/ocr");
    const app = mkdtempSync(path.join(os.tmpdir(), "pb-app-"));
    const tmp = mkdtempSync(path.join(os.tmpdir(), "pb-tmp-"));
    expect(ocrCachePath(app, tmp)).toBe(path.join(app, ".cache", "tesseract"));

    const readOnly = mkdtempSync(path.join(os.tmpdir(), "pb-ro-"));
    chmodSync(readOnly, 0o555);
    const dir = ocrCachePath(readOnly, tmp);
    chmodSync(readOnly, 0o755);
    expect(dir).toBe(path.join(tmp, "packbrief-tesseract"));
    expect(existsSync(dir)).toBe(true);
  });
});
