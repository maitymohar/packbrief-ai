import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import { recognizeWords } from "@/lib/ocr";
import { runRules } from "@/lib/rules";
import { mergeRulesIntoAudit } from "@/lib/rules/merge";
import { scoreAudit } from "@/lib/eval/score";
import { loadSamples } from "../helpers/samples";

const samples = loadSamples();
const ocrText: Record<string, string> = {};
beforeAll(async () => {
  for (const s of samples) {
    const r = await recognizeWords("data:image/png;base64," + fs.readFileSync(s.imagePath).toString("base64"));
    ocrText[s.id] = r.words.map((w) => w.t).join(" ");
  }
}, 180_000);

const keyFor = (id: string) => JSON.parse(fs.readFileSync(id === "dancing-fish" ? "public/demo/expected.json" : `public/samples/${id}/expected.json`, "utf8"));

describe("rule checks with recognised text", () => {
  for (const s of samples) {
    it(`${s.id}: adding OCR text causes no new findings (no false alarms)`, () => {
      const base = runRules({ email: s.email, artwork: s.artwork }).map((f) => f.rule_id).sort();
      const withOcr = runRules({ email: s.email, artwork: `${s.artwork} | Recognised text: ${ocrText[s.id]}` }).map((f) => f.rule_id).sort();
      expect(withOcr).toEqual(base);
    });
  }
  it("OCR text alone (the AI read nothing) still catches most planted issues", () => {
    let found = 0;
    let total = 0;
    for (const s of samples) {
      const empty = { summary: "", panels_read: [], conflicts: [], hidden_impacts: [], missing_info: [] };
      const score = scoreAudit(mergeRulesIntoAudit(empty, s.email, ocrText[s.id]), keyFor(s.id));
      found += score.found;
      total += score.total;
    }
    expect(found / total).toBeGreaterThanOrEqual(0.8);
  });
});
