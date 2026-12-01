/**
 * LIVE smoke test: sends the demo artwork + email to each configured provider
 * (Claude, Gemini, OpenAI and/or a local Ollama model) and checks the answer has the right shape and catches
 * the demo's known issues. Keys are read from .env.local.
 *   npm run test:live
 * Each provider makes 2 API calls (audit + brief). Providers without a key are skipped.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import nextEnv from "@next/env";
import type { AuditResult, BriefResult } from "@/lib/types";

nextEnv.loadEnvConfig(process.cwd());

const { callAIJSON } = await import("@/lib/ai");
const { AUDIT_SYSTEM, BRIEF_SYSTEM, auditPrompt, briefPrompt } = await import("@/lib/prompts");
const { DEMO_EMAIL } = await import("@/lib/demo/email");
const { normBox } = await import("@/lib/image");

const image = "data:image/png;base64," + fs.readFileSync(path.join(process.cwd(), "public/demo/dancing-fish-artwork.png")).toString("base64");

const providers = [
  { id: "claude" as const, enabled: !!process.env.ANTHROPIC_API_KEY },
  { id: "gemini" as const, enabled: !!process.env.GEMINI_API_KEY },
  { id: "openai" as const, enabled: !!process.env.OPENAI_API_KEY },
  { id: "ollama" as const, enabled: !!process.env.OLLAMA_MODEL },
];

if (!providers.some((p) => p.enabled)) {
  console.warn("No ANTHROPIC_API_KEY, GEMINI_API_KEY, OPENAI_API_KEY or OLLAMA_MODEL in .env or .env.local: live tests skipped.");
}

for (const p of providers) {
  describe.skipIf(!p.enabled)(`live ${p.id}`, () => {
    let audit: AuditResult;

    it("audit: reads panels, finds the weight conflict, honey warning and missing nutrition", async () => {
      audit = await callAIJSON<AuditResult>(p.id, { system: AUDIT_SYSTEM, prompt: auditPrompt(DEMO_EMAIL), image: { data: image } });
      expect(Array.isArray(audit.panels_read)).toBe(true);
      expect(audit.panels_read.length).toBeGreaterThanOrEqual(3);
      expect(JSON.stringify(audit.conflicts)).toMatch(/450\s?g/);
      expect(JSON.stringify(audit.hidden_impacts)).toMatch(/infant|12 months/i);
      expect(JSON.stringify(audit.hidden_impacts)).toMatch(/serving/i);
      expect(JSON.stringify(audit.missing_info)).toMatch(/nutrition/i);
      // Must not invent numbers: nutrition fields should be asked for, not filled.
      const boxes = [...audit.conflicts, ...audit.hidden_impacts].map((x) => x.box_2d).filter(Boolean);
      boxes.forEach((b) => expect(normBox(b)).not.toBeNull());
    });

    it("brief: one row per location, recalculated servings, GS1 placeholder, valid boxes", async () => {
      const answers = {
        conflicts: {
          C1: { choice: "450g" },
          C2: { choice: 'Keep "HIGH IN FIBRE" unchanged' },
        },
        missing: {
          M1: { values: { energy_kj: "1990", energy_kcal: "476", fat: "20.1", saturates: "4.3", carbohydrate: "58.9", sugars: "18.2", fibre: "7.9", protein: "11.4", salt: "0.20" } },
          M2: { values: {}, reserve: true },
        },
      };
      const brief = await callAIJSON<BriefResult>(p.id, { system: BRIEF_SYSTEM, prompt: briefPrompt(DEMO_EMAIL, answers, audit), image: { data: image } });
      expect(brief.rows.length).toBeGreaterThanOrEqual(6);
      const weightRows = brief.rows.filter((r) => /450\s?g/.test(r.new_value) && /weight/i.test(r.element + r.current_value));
      expect(weightRows.length, "net weight should be split into Front + Back rows").toBeGreaterThanOrEqual(2);
      expect(JSON.stringify(brief.rows)).toMatch(/10 servings/);
      expect(JSON.stringify(brief.rows)).toContain("[LEAVE BLANK - RESERVED FOR GS1 BARCODE]");
      expect(brief.rows.every((r) => r.tag === "Explicit" || r.tag === "Inferred")).toBe(true);
      expect(brief.locked_elements.length).toBeGreaterThan(0);
      const withBox = brief.rows.filter((r) => normBox(r.box_2d));
      expect(withBox.length / brief.rows.length, "most rows should have a valid box_2d").toBeGreaterThan(0.7);
    });
  });
}
