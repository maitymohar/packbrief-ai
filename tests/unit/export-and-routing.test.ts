import { afterEach, describe, expect, it } from "vitest";
import { briefToCleanJSON, briefToMarkdown, rowsToMarkdownTable } from "@/lib/export";
import { availableProviders, resolveProvider } from "@/lib/ai";
import { AUDIT_SYSTEM, BRIEF_SYSTEM, auditPrompt, briefPrompt } from "@/lib/prompts";
import type { WorkbenchRow } from "@/lib/types";

const row = (over: Partial<WorkbenchRow> = {}): WorkbenchRow => ({
  id: "R1", element: "Net weight", current_value: "500g", new_value: "450g", location: "Front", panel: "Front",
  reason: "Pack size | change", tag: "Explicit", source: "Email 1", box_2d: [1, 2, 3, 4], status: "accepted", ...over,
});

describe("exports", () => {
  it("builds a markdown table with one line per row and escaped pipes", () => {
    const md = rowsToMarkdownTable([row(), row({ id: "R2", manual: true })]);
    const lines = md.trim().split("\n");
    expect(lines).toHaveLength(4); // header + divider + 2 rows
    expect(md).toContain("Pack size \\| change");
    expect(lines[3]).toContain("| Manual |");
  });
  it("full markdown brief includes locked elements and notes", () => {
    const md = briefToMarkdown("T", [row()], [{ id: "L1", element: "Logo", location: "Front", current_value: "Fish", box_2d: null }], ["Due Friday"]);
    expect(md).toMatch(/^# T/);
    expect(md).toContain("DO NOT CHANGE");
    expect(md).toContain("**Logo**");
    expect(md).toContain("- Due Friday");
  });
  it("clean JSON is valid and numbered", () => {
    const j = JSON.parse(briefToCleanJSON("T", [row(), row({ id: "R2" })], [], []));
    expect(j.changes.map((c: { line: number }) => c.line)).toEqual([1, 2]);
    expect(j.do_not_change).toEqual([]);
  });
});

describe("provider routing", () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });
  const set = (a?: string, g?: string, pref?: string, o?: string) => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.OLLAMA_MODEL;
    delete process.env.AI_PROVIDER;
    if (a) process.env.ANTHROPIC_API_KEY = a;
    if (g) process.env.GEMINI_API_KEY = g;
    if (o) process.env.OPENAI_API_KEY = o;
    if (pref) process.env.AI_PROVIDER = pref;
  };
  it("returns null (demo mode) with no keys", () => {
    set();
    expect(availableProviders()).toEqual([]);
    expect(resolveProvider()).toBeNull();
  });
  it("defaults to Claude when both keys exist", () => {
    set("a", "g");
    expect(resolveProvider()).toBe("claude");
  });
  it("honours AI_PROVIDER and per-request choice", () => {
    set("a", "g", "gemini");
    expect(resolveProvider()).toBe("gemini");
    expect(resolveProvider("claude")).toBe("claude");
  });
  it("falls back to the provider that has a key", () => {
    set(undefined, "g");
    expect(resolveProvider("claude")).toBe("gemini");
  });
  it("supports OpenAI as a provider", () => {
    set(undefined, undefined, undefined, "o");
    expect(availableProviders()).toEqual(["openai"]);
    expect(resolveProvider()).toBe("openai");
    set("a", "g", "openai", "o");
    expect(resolveProvider()).toBe("openai");
    expect(resolveProvider("gemini")).toBe("gemini");
  });
  it("offers the local Ollama model only when OLLAMA_MODEL is set", () => {
    set();
    expect(availableProviders()).not.toContain("ollama");
    process.env.OLLAMA_MODEL = "qwen2.5vl:7b";
    expect(availableProviders()).toEqual(["ollama"]);
    expect(resolveProvider()).toBe("ollama");
  });
  it("offers OpenRouter when OPENROUTER_API_KEY is set, after the paid providers", () => {
    set();
    process.env.OPENROUTER_API_KEY = "or";
    expect(availableProviders()).toEqual(["openrouter"]);
    expect(resolveProvider()).toBe("openrouter");
    process.env.OLLAMA_MODEL = "qwen2.5vl:7b";
    expect(availableProviders()).toEqual(["openrouter", "ollama"]);
    expect(resolveProvider("ollama")).toBe("ollama");
  });
  it("ignores an unknown requested provider and uses AI_PROVIDER", () => {
    set("a", undefined, "openai", "o");
    expect(resolveProvider("mistral")).toBe("openai");
  });
});

describe("prompts keep the strict rules", () => {
  it.each([["audit", AUDIT_SYSTEM + auditPrompt("x")], ["brief", BRIEF_SYSTEM + briefPrompt("x", { conflicts: {}, missing: {} })]])(
    "%s prompt",
    (_n, p) => {
      expect(p).toMatch(/VERBATIM/);
      expect(p).toMatch(/SPLIT MULTI-LOCATION/);
      expect(p).toContain("[LEAVE BLANK - RESERVED FOR GS1 BARCODE]");
      expect(p).toMatch(/\[ymin, ?xmin, ?ymax, ?xmax\]/);
      expect(p).toMatch(/0-1000/);
    }
  );
});
