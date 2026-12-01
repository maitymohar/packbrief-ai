/**
 * Accuracy score: runs every sample product through a real AI provider and scores
 *   - AI only        (what the model found)
 *   - AI + rules     (after the rule checks are merged in)
 *   - Rules only     (rule checks on the true artwork text, no AI; for reference)
 * against each product's answer key. Writes eval/results.md and eval/results.json.
 *   npm run eval                      # default provider from .env
 *   EVAL_PROVIDER=ollama npm run eval # pick one
 *   EVAL_ONLY=3-ember-oak-bbq-sauce npm run eval  # one product
 * Costs one AI call per product (4 in total).
 */
import { afterAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());

const { callAIJSON, modelFor, resolveProvider } = await import("@/lib/ai");
const { AUDIT_SYSTEM, auditPrompt } = await import("@/lib/prompts");
const { normalizeAudit } = await import("@/lib/normalize");
const { mergeRulesIntoAudit } = await import("@/lib/rules/merge");
const { scoreAudit } = await import("@/lib/eval/score");
const { loadSamples } = await import("../helpers/samples");
type Score = import("@/lib/eval/score").Score;

const provider = resolveProvider(process.env.EVAL_PROVIDER);
const keyFor = (id: string) =>
  JSON.parse(fs.readFileSync(path.join(process.cwd(), id === "dancing-fish" ? "public/demo/expected.json" : `public/samples/${id}/expected.json`), "utf8"));

const results: { id: string; product: string; seconds: number; ai: Score; aiRules: Score; rules: Score; error?: string }[] = [];

describe.skipIf(!provider)(`accuracy on ${provider ?? "(no provider)"}`, () => {
  for (const s of loadSamples().filter((x) => !process.env.EVAL_ONLY || process.env.EVAL_ONLY.split(",").includes(x.id))) {
    it(s.id, async () => {
      const key = keyFor(s.id);
      const empty = { summary: "", panels_read: s.panels, conflicts: [], hidden_impacts: [], missing_info: [] };
      const rules = scoreAudit(mergeRulesIntoAudit(empty, s.email), key);
      const image = "data:image/png;base64," + fs.readFileSync(s.imagePath).toString("base64");
      const t = Date.now();
      try {
        const ai = normalizeAudit(await callAIJSON<unknown>(provider!, { system: AUDIT_SYSTEM, prompt: auditPrompt(s.email), image: { data: image } }));
        const merged = mergeRulesIntoAudit(ai, s.email);
        fs.mkdirSync("eval/raw", { recursive: true });
        fs.writeFileSync(`eval/raw/${s.id}.json`, JSON.stringify({ ai, merged }, null, 2));
        results.push({ id: s.id, product: key.product, seconds: Math.round((Date.now() - t) / 1000), ai: scoreAudit(ai, key), aiRules: scoreAudit(merged, key), rules });
      } catch (e) {
        const zero = { found: 0, total: key.issues.length, hits: [] };
        results.push({ id: s.id, product: key.product, seconds: Math.round((Date.now() - t) / 1000), ai: zero, aiRules: zero, rules, error: (e as Error).message });
        throw e;
      }
      const r = results[results.length - 1];
      expect(r.aiRules.found).toBeGreaterThanOrEqual(r.ai.found); // rules never make it worse
    });
  }
});

afterAll(() => {
  if (!results.length) return;
  const sum = (k: "ai" | "aiRules" | "rules") => results.reduce((n, r) => n + r[k].found, 0);
  const total = results.reduce((n, r) => n + r.ai.total, 0);
  const pct = (n: number) => `${Math.round((n / total) * 100)}%`;
  const lines = [
    `# PackBrief AI accuracy`,
    ``,
    `Model: **${provider} (${modelFor(provider!)})**, run ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC.`,
    `Each product has an answer key of planted issues (conflicts, hidden impacts, missing data). A hit means the audit raised that issue.`,
    ``,
    `| Product | AI only | AI + rule checks | Rule checks only* | Time |`,
    `|---|---|---|---|---|`,
    ...results.map((r) => `| ${r.product} | ${r.ai.found}/${r.ai.total} | **${r.aiRules.found}/${r.aiRules.total}** | ${r.rules.found}/${r.rules.total} | ${r.seconds}s${r.error ? " (error)" : ""} |`),
    `| **Total** | **${sum("ai")}/${total} (${pct(sum("ai"))})** | **${sum("aiRules")}/${total} (${pct(sum("aiRules"))})** | ${sum("rules")}/${total} (${pct(sum("rules"))}) | |`,
    ``,
    `*Rule checks only = the rules run on the true artwork text, with no AI. In the app the rules read the text the AI extracted, so "AI + rule checks" is the real-world number.`,
    ``,
    `## Missed issues (AI + rule checks)`,
    ...results.flatMap((r) => {
      const missed = r.aiRules.hits.filter((h) => !h.found);
      return [`- **${r.product}:** ${missed.length ? missed.map((h) => h.label).join("; ") : "none"}${r.error ? ` (error: ${r.error.slice(0, 120)})` : ""}`];
    }),
  ];
  fs.mkdirSync("eval", { recursive: true });
  fs.writeFileSync("eval/results.md", lines.join("\n") + "\n");
  fs.writeFileSync("eval/results.json", JSON.stringify({ provider, model: modelFor(provider!), results }, null, 2));
  console.log(lines.join("\n"));
});
