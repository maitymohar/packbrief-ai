import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { mergeRulesIntoAudit } from "@/lib/rules/merge";
import { scoreAudit, type AnswerKey } from "@/lib/eval/score";
import { MOCK_AUDIT } from "@/lib/demo/mock";
import { loadSamples } from "../helpers/samples";

const keyFor = (id: string): AnswerKey =>
  JSON.parse(fs.readFileSync(path.join(process.cwd(), id === "dancing-fish" ? "public/demo/expected.json" : `public/samples/${id}/expected.json`), "utf8"));

describe("answer keys", () => {
  it("the hand-written demo audit scores 6/6 on its own key", () => {
    expect(scoreAudit(MOCK_AUDIT, keyFor("dancing-fish"))).toMatchObject({ found: 6, total: 6 });
  });
  it("an empty audit scores 0", () => {
    for (const s of loadSamples()) expect(scoreAudit({ conflicts: [], hidden_impacts: [], missing_info: [] }, keyFor(s.id)).found).toBe(0);
  });
});

describe("rules-only score (no AI, true artwork text)", () => {
  const expectedMin: Record<string, number> = { "dancing-fish": 6, "1-moonbeam-oat-drink": 6, "2-little-sprout-baby-puree": 6, "3-ember-oak-bbq-sauce": 7 };
  for (const s of loadSamples()) {
    it(`${s.id}`, () => {
      const empty = { summary: "", panels_read: s.panels, conflicts: [], hidden_impacts: [], missing_info: [] };
      const score = scoreAudit(mergeRulesIntoAudit(empty, s.email), keyFor(s.id));
      expect(score.found, score.hits.filter((h) => !h.found).map((h) => h.label).join("; ")).toBeGreaterThanOrEqual(expectedMin[s.id]);
    });
  }
});
