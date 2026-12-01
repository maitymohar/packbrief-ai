import { describe, expect, it } from "vitest";
import { applyRulesToBrief, mergeRulesIntoAudit } from "@/lib/rules/merge";
import { MOCK_AUDIT, buildMockBrief } from "@/lib/demo/mock";
import { DEMO_EMAIL } from "@/lib/demo/email";
import type { AuditResult, BriefResult } from "@/lib/types";
import { loadSamples } from "../helpers/samples";

const sprout = loadSamples().find((s) => s.id === "2-little-sprout-baby-puree")!;

/** What qwen2.5vl:7b actually returned for the baby purée: it missed honey, sugar and vegan. */
const weakAudit: AuditResult = {
  summary: "Artwork for Little Sprout Apple & Mango Smooth Purée.",
  panels_read: sprout.panels,
  conflicts: [{ id: "C1", title: "Recipe change and age stage", description: "The email changes the age stage from 6 to 4 months and renames the product.", sources: [], options: ["From 4 months", "From 6 months"], allow_custom: true }],
  hidden_impacts: [{ id: "H1", title: "Nutritional information", description: "The email does not provide new nutritional values.", affected_elements: [], severity: "medium" }],
  missing_info: [{ id: "M1", label: "Nutritional values", description: "New nutrition values are needed.", required: true, fields: [] }],
};

describe("mergeRulesIntoAudit", () => {
  it("adds the findings a weak model missed, and confirms the ones it got", () => {
    const a = mergeRulesIntoAudit(weakAudit, sprout.email);
    const all = [...a.conflicts, ...a.hidden_impacts, ...a.missing_info];
    const added = all.filter((x) => x.rule?.status === "added").map((x) => x.rule!.id);
    expect(added).toEqual(expect.arrayContaining(["HONEY_INFANTS", "NO_ADDED_SUGAR", "VEGAN_CLAIM", "PER_PORTION_COLUMN", "BARCODE_NET_QUANTITY"]));
    expect(a.missing_info.find((m) => m.id === "M1")!.rule?.status).toBe("confirmed"); // nutrition, found by both
    expect(a.conflicts.find((c) => c.rule?.id === "HONEY_INFANTS")!.options.length).toBeGreaterThanOrEqual(2);
    expect(a.rule_stats).toEqual({ findings: 6, confirmed: 1, added: 5 });
  });
  it("only confirms (adds nothing) when the AI already found everything: demo data", () => {
    const a = mergeRulesIntoAudit(MOCK_AUDIT, DEMO_EMAIL);
    expect(a.rule_stats).toEqual({ findings: 6, confirmed: 6, added: 0 });
    expect(a.hidden_impacts.find((h) => h.id === "H3")!.rule).toMatchObject({ id: "HONEY_INFANTS", status: "confirmed" });
    expect(a.conflicts).toHaveLength(MOCK_AUDIT.conflicts.length);
  });
  it("never adds duplicates when run twice", () => {
    const once = mergeRulesIntoAudit(weakAudit, sprout.email);
    const twice = mergeRulesIntoAudit(once, sprout.email);
    expect(twice.hidden_impacts.length + twice.conflicts.length + twice.missing_info.length).toBe(
      once.hidden_impacts.length + once.conflicts.length + once.missing_info.length
    );
    expect(twice.rule_stats!.added).toBe(0);
  });
});

describe("applyRulesToBrief (servings arithmetic)", () => {
  const panels = MOCK_AUDIT.panels_read;
  const row = (element: string, current_value: string, new_value: string) => ({
    id: element, element, current_value, new_value, location: "", panel: "Back", reason: "", tag: "Explicit" as const, source: "", box_2d: null,
  });
  /** What the local model wrote for the demo: weight rows, but no servings row. */
  const weakBrief: BriefResult = {
    title: "Brief",
    rows: [row("Net weight", "500g e", "450g e"), row("Net weight", "500g e", "450g e")],
    locked_elements: [],
    agency_notes: [],
  };

  it("adds the missing servings row for the pack size the brief chose", () => {
    const b = applyRulesToBrief(weakBrief, DEMO_EMAIL, panels);
    const s = b.rows.find((r) => r.element === "Servings per pack")!;
    expect(s.new_value).toBe("This pack contains 10 servings of 45g");
    expect(s.tag).toBe("Inferred");
    expect(s.rule).toMatchObject({ id: "SERVINGS_MATHS", status: "added" });
  });
  it("corrects a wrong servings value", () => {
    const wrong = { ...weakBrief, rows: [...weakBrief.rows, row("Servings per pack", "This pack contains approx. 11 servings of 45g", "This pack contains approx. 11 servings of 45g")] };
    const s = applyRulesToBrief(wrong, DEMO_EMAIL, panels).rows.find((r) => r.element === "Servings per pack")!;
    expect(s.new_value).toBe("This pack contains 10 servings of 45g");
    expect(s.reason).toMatch(/450g ÷ 45g/);
  });
  it("confirms the demo brief's own (correct) servings row for both weight choices", () => {
    for (const [choice, text] of [["450g (P.S. from Ops, latest instruction)", "10 servings"], ["400g (original point 1)", "approx. 9 servings"]]) {
      const mock = buildMockBrief({ conflicts: { C1: { choice } }, missing: {} });
      const b = applyRulesToBrief(mock, DEMO_EMAIL, panels);
      const s = b.rows.find((r) => r.element === "Servings per pack")!;
      expect(s.new_value).toContain(text);
      expect(s.rule?.status).toBe("confirmed");
      expect(b.rows).toHaveLength(mock.rows.length);
    }
  });
  it("leaves the brief alone when it never settled on a pack size", () => {
    const undecided = { ...weakBrief, rows: [row("Net weight", "500g e", "[AWAITING DATA – DO NOT ESTIMATE]")] };
    expect(applyRulesToBrief(undecided, DEMO_EMAIL, panels).rows).toHaveLength(1);
  });
});
