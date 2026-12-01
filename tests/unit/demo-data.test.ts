import { describe, expect, it } from "vitest";
import { MOCK_AUDIT, buildMockBrief } from "@/lib/demo/mock";
import { DEMO_EMAIL } from "@/lib/demo/email";
import { EL, PANELS, toBox } from "@/lib/demo/layout";
import { normBox } from "@/lib/image";
import type { ClarificationAnswers } from "@/lib/types";

const NUTRITION = {
  energy_kj: "2000", energy_kcal: "480", fat: "20.0", saturates: "4.0", carbohydrate: "60.0",
  sugars: "18.0", fibre: "8.0", protein: "12.0", salt: "0.20",
};

function answers(over: Partial<{ weight: string; fibre: string; nutrition: Record<string, string>; ean: string; reserve: boolean }> = {}): ClarificationAnswers {
  return {
    conflicts: {
      C1: { choice: over.weight ?? "450g (P.S. from Ops, latest instruction)" },
      C2: { choice: over.fibre ?? 'Keep "HIGH IN FIBRE" unchanged (Legal, latest instruction)' },
    },
    missing: {
      M1: { values: over.nutrition ?? NUTRITION },
      M2: { values: { ean13: over.ean ?? "" }, reserve: over.reserve ?? true },
    },
  };
}

describe("demo artwork layout", () => {
  it("every element sits inside the canvas and converts to a valid box", () => {
    for (const [id, r] of Object.entries(EL)) {
      const b = toBox(r);
      expect(normBox(b), id).not.toBeNull();
      b.forEach((v) => expect(v).toBeGreaterThanOrEqual(0));
      b.forEach((v) => expect(v).toBeLessThanOrEqual(1000));
    }
  });
  it("panels cover the full width without gaps", () => {
    const ps = Object.values(PANELS).sort((a, b) => a.x - b.x);
    for (let i = 1; i < ps.length; i++) expect(ps[i].x).toBe(ps[i - 1].x + ps[i - 1].w);
  });
});

describe("demo email", () => {
  it("contains the two contradicting instructions the audit must catch", () => {
    expect(DEMO_EMAIL).toMatch(/500g to 400g/);
    expect(DEMO_EMAIL).toMatch(/450g, not 400g/);
    expect(DEMO_EMAIL).toMatch(/Source of Fibre/);
    expect(DEMO_EMAIL).toMatch(/don't touch the High in Fibre/);
  });
});

describe("mock audit", () => {
  it("reads all 4 panels and reports conflicts, impacts and missing info", () => {
    expect(MOCK_AUDIT.panels_read.map((p) => p.panel)).toEqual(["Front", "Back", "Left Side", "Right Side"]);
    expect(MOCK_AUDIT.conflicts).toHaveLength(2);
    expect(MOCK_AUDIT.hidden_impacts).toHaveLength(4);
    expect(MOCK_AUDIT.missing_info).toHaveLength(2);
  });
  it("flags the infant honey warning and servings maths as hidden impacts", () => {
    const text = JSON.stringify(MOCK_AUDIT.hidden_impacts);
    expect(text).toMatch(/infants under 12 months/);
    expect(text).toMatch(/servings/i);
  });
  it("never ships invented nutrition values (missing info asks for them)", () => {
    const m1 = MOCK_AUDIT.missing_info.find((m) => m.id === "M1")!;
    expect(m1.required).toBe(true);
    expect(m1.fields.map((f) => f.key)).toContain("fibre");
  });
});

describe("mock brief", () => {
  it("splits net weight into separate Front and Back rows", () => {
    const rows = buildMockBrief(answers()).rows.filter((r) => r.element === "Net weight");
    expect(rows.map((r) => r.panel).sort()).toEqual(["Back", "Front"]);
    rows.forEach((r) => expect(r.new_value).toContain("450g"));
  });
  it.each([
    ["450g (P.S. from Ops, latest instruction)", "This pack contains 10 servings of 45g"],
    ["400g (original point 1)", "This pack contains approx. 9 servings of 45g"],
    ["900g", "This pack contains 20 servings of 45g"],
  ])("recalculates servings per pack for %s", (weight, expected) => {
    const r = buildMockBrief(answers({ weight })).rows.find((x) => x.element === "Servings per pack")!;
    expect(r.new_value).toBe(expected);
    expect(r.tag).toBe("Inferred");
  });
  it("calculates the per 45g column from the supplied per 100g values", () => {
    const r = buildMockBrief(answers()).rows.find((x) => x.element.includes("per 45g"))!;
    expect(r.new_value).toContain("900kJ/216kcal");
    expect(r.new_value).toContain("Fat 9.0g");
    expect(r.new_value).toContain("Salt 0.09g");
  });
  it("leaves nutrition as a placeholder when values are incomplete", () => {
    const r = buildMockBrief(answers({ nutrition: { fat: "20" } })).rows.find((x) => x.element.includes("per 100g"))!;
    expect(r.new_value).toMatch(/AWAITING/);
  });
  it("reserves the barcode with the exact GS1 placeholder", () => {
    const r = buildMockBrief(answers()).rows.find((x) => x.element === "Barcode")!;
    expect(r.new_value).toBe("[LEAVE BLANK - RESERVED FOR GS1 BARCODE]");
  });
  it("uses a supplied 13-digit EAN when not reserved", () => {
    const r = buildMockBrief(answers({ ean: "5012345678917", reserve: false })).rows.find((x) => x.element === "Barcode")!;
    expect(r.new_value).toBe("5012345678917");
  });
  it("keeps the fibre roundel locked by default, and moves it to a change row when chosen", () => {
    const keep = buildMockBrief(answers());
    expect(keep.locked_elements.some((l) => l.element === "Fibre claim roundel")).toBe(true);
    expect(keep.rows.some((r) => r.element === "Fibre claim roundel")).toBe(false);
    const change = buildMockBrief(answers({ fibre: 'Change to "SOURCE OF FIBRE"' }));
    expect(change.rows.find((r) => r.element === "Fibre claim roundel")?.new_value).toBe("SOURCE OF FIBRE");
    expect(change.locked_elements.some((l) => l.element === "Fibre claim roundel")).toBe(false);
  });
  it("adds the infant honey warning row", () => {
    const r = buildMockBrief(answers()).rows.find((x) => /honey warning/i.test(x.element))!;
    expect(r.new_value).toBe("Not suitable for infants under 12 months.");
  });
  it("gives every row and locked element a unique id and a valid box", () => {
    const b = buildMockBrief(answers());
    const ids = [...b.rows.map((r) => r.id), ...b.locked_elements.map((l) => l.id)];
    expect(new Set(ids).size).toBe(ids.length);
    [...b.rows, ...b.locked_elements].forEach((x) => expect(normBox(x.box_2d), x.id).not.toBeNull());
  });
  it("locks logo, allergens, recycling and storage", () => {
    const names = buildMockBrief(answers()).locked_elements.map((l) => l.element).join("|");
    for (const n of ["logo", "Allergy", "Recycling", "Storage"]) expect(names).toMatch(new RegExp(n, "i"));
  });
});
