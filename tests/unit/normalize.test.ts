import { describe, expect, it } from "vitest";
import { normalizeAudit, normalizeBrief, str } from "@/lib/normalize";
import { geminiErrorMessage, parseJSONLoose } from "@/lib/gemini";
import { dataUrlBytes } from "@/lib/image";

describe("str", () => {
  it("coerces non-strings to text", () => {
    expect(str(null)).toBe("");
    expect(str(undefined, "x")).toBe("x");
    expect(str(450)).toBe("450");
    expect(str({ a: 1 })).toBe('{"a":1}');
  });
});

describe("normalizeBrief", () => {
  it("fills missing text fields with strings instead of null", () => {
    const b = normalizeBrief({ rows: [{ id: "R1", element: "Net weight", new_value: null, current_value: 500 }] });
    expect(b.rows[0].new_value).toBe("");
    expect(b.rows[0].current_value).toBe("500");
    expect(b.rows[0].tag).toBe("Explicit");
    expect(b.title).toBe("Artwork Revision Brief");
  });
  it("makes duplicate and missing ids unique across rows and locked elements", () => {
    const b = normalizeBrief({
      rows: [{ id: "R1" }, { id: "R1" }, {}],
      locked_elements: [{ id: "R1" }, { id: "" }],
    });
    const ids = [...b.rows, ...b.locked_elements].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.length > 0)).toBe(true);
  });
  it("drops exact duplicate rows but keeps the same change in two places", () => {
    const row = (location: string) => ({ element: "Net weight", current_value: "500g ℮", new_value: "450g ℮", location });
    const b = normalizeBrief({ rows: [row("Front"), row("Back"), row("Front"), row("Front")] });
    expect(b.rows.map((x) => x.location)).toEqual(["Front", "Back"]);
  });
  it("survives a completely wrong shape", () => {
    expect(normalizeBrief("nope")).toEqual({ title: "Artwork Revision Brief", rows: [], locked_elements: [], agency_notes: [] });
    expect(normalizeBrief({ rows: "x", agency_notes: [1, null, "Ship by Friday"] }).agency_notes).toEqual(["1", "Ship by Friday"]);
  });
});

describe("normalizeAudit", () => {
  it("gives conflicts, impacts and missing info unique ids", () => {
    const a = normalizeAudit({ conflicts: [{ title: "a" }, { title: "b" }], hidden_impacts: [{ id: "C1" }], missing_info: [{ fields: [{ key: "k" }, { key: "k" }] }] });
    expect(a.conflicts.map((c) => c.id)).toEqual(["C1", "C2"]);
    expect(a.hidden_impacts[0].id).not.toBe("C1");
    const keys = a.missing_info[0].fields.map((f) => f.key);
    expect(new Set(keys).size).toBe(2);
  });
  it("de-duplicates options and defaults severity", () => {
    const a = normalizeAudit({ conflicts: [{ id: "C1", options: ["A", "A", "B"] }], hidden_impacts: [{ id: "H1", severity: "urgent" }] });
    expect(a.conflicts[0].options).toEqual(["A", "B"]);
    expect(a.hidden_impacts[0].severity).toBe("medium");
  });
});

describe("geminiErrorMessage", () => {
  it("explains a zero free-tier quota", () => {
    const body = '{"error":{"code":429,"message":"Quota exceeded for metric: generate_content_free_tier_input_token_count, limit: 0, model: gemini-3.1-pro"}}';
    const msg = geminiErrorMessage(429, body);
    expect(msg).toMatch(/no free-tier quota/);
    expect(msg).toMatch(/billing/);
  });
  it("treats other 429s as a temporary rate limit", () => {
    expect(geminiErrorMessage(429, '{"error":{"message":"limit: 5"}}')).toMatch(/rate limit/);
  });
  it("keeps the raw body for other errors", () => {
    expect(geminiErrorMessage(500, "boom")).toBe("Gemini API error 500: boom");
  });
});

describe("parseJSONLoose errors", () => {
  it("does not blame Gemini specifically", () => {
    expect(() => parseJSONLoose("{broken")).toThrow(/AI model/);
    expect(() => parseJSONLoose("x { not: json } y")).toThrow(/AI model/);
  });
});

describe("dataUrlBytes", () => {
  it("computes decoded size from base64", () => {
    expect(dataUrlBytes("data:image/png;base64,QUJD")).toBe(3); // "ABC"
    expect(dataUrlBytes("data:image/png;base64,QUI=")).toBe(2); // "AB"
    expect(dataUrlBytes("QQ==")).toBe(1);
  });
});

describe("openAIErrorMessage", () => {
  it("explains an account with no credit", async () => {
    const { openAIErrorMessage } = await import("@/lib/openai");
    const msg = openAIErrorMessage(429, '{"error":{"code":"insufficient_quota","message":"You exceeded your current quota"}}');
    expect(msg).toMatch(/no credit/);
    // Shape OpenAI actually returns for an empty prepaid balance
    const exhausted = '{"error":{"message":"You have no credits remaining.","type":"insufficient_quota","code":"credit_balance_exhausted"}}';
    expect(openAIErrorMessage(429, exhausted)).toMatch(/no credit/);
  });
  it("explains a bad key and an unknown model", async () => {
    const { openAIErrorMessage } = await import("@/lib/openai");
    expect(openAIErrorMessage(401, "{}")).toMatch(/OPENAI_API_KEY/);
    expect(openAIErrorMessage(404, '{"error":{"code":"model_not_found"}}')).toMatch(/OPENAI_MODEL/);
  });
});
