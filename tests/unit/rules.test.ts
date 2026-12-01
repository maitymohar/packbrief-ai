import { describe, expect, it } from "vitest";
import { runRules } from "@/lib/rules";
import { loadSamples } from "../helpers/samples";

const samples = Object.fromEntries(loadSamples().map((s) => [s.id, s]));
const ids = (id: string) => runRules({ email: samples[id].email, artwork: samples[id].artwork }).map((f) => f.rule_id);
const find = (id: string, rule: string) => runRules({ email: samples[id].email, artwork: samples[id].artwork }).find((f) => f.rule_id === rule)!;

describe("rules engine on the sample products (true artwork text)", () => {
  it.each([
    ["dancing-fish", ["PACK_SIZE_CONFLICT", "PS_OVERRIDE_HIGH_FIBRE", "BARCODE_PENDING", "HONEY_INFANTS", "SERVINGS_MATHS", "RECIPE_NUTRITION"]],
    ["1-moonbeam-oat-drink", ["NO_ADDED_SUGAR", "GLUTEN_FREE", "SERVINGS_MATHS", "PER_PORTION_COLUMN", "NUTRIENT_CLAIM", "RECIPE_NUTRITION"]],
    ["2-little-sprout-baby-puree", ["HONEY_INFANTS", "NO_ADDED_SUGAR", "VEGAN_CLAIM", "PER_PORTION_COLUMN", "BARCODE_NET_QUANTITY", "RECIPE_NUTRITION"]],
    ["3-ember-oak-bbq-sauce", ["PS_OVERRIDE_HEAT_LEVEL", "VEGAN_CLAIM", "REDUCED_CLAIM", "NEW_ALLERGEN_MUSTARD", "SERVINGS_MATHS", "BARCODE_NET_QUANTITY", "RECIPE_NUTRITION"]],
  ])("%s: finds exactly the planted issues", (id, expected) => {
    expect(ids(id).sort()).toEqual([...expected].sort());
  });

  it("computes servings for each candidate weight in the demo (400g vs 450g conflict)", () => {
    const opts = find("dancing-fish", "SERVINGS_MATHS").servings!.options;
    expect(opts.map((o) => [o.pack, o.text])).toEqual([
      ["400g", "This pack contains approx. 9 servings of 45g"],
      ["450g", "This pack contains 10 servings of 45g"],
    ]);
  });
  it("uses the new serving size (oat drink: 1L / 200ml = 5)", () => {
    expect(find("1-moonbeam-oat-drink", "SERVINGS_MATHS").servings!.options[0].text).toBe("This pack contains 5 servings of 200ml");
  });
  it("scales an 'approx. N per bottle' statement by volume (BBQ: 38 × 470/500 ≈ 36)", () => {
    expect(find("3-ember-oak-bbq-sauce", "SERVINGS_MATHS").servings!.options[0].text).toBe("Approx. 36 servings per bottle");
  });
  it("rejects a reduced-salt claim below 25%", () => {
    const f = find("3-ember-oak-bbq-sauce", "REDUCED_CLAIM");
    expect(f.title).toMatch(/not allowed/);
    expect(f.description).toMatch(/23\.8%/);
  });
  it("treats honey with a 'from N months' stage as a blocking conflict", () => {
    const f = find("2-little-sprout-baby-puree", "HONEY_INFANTS");
    expect(f.kind).toBe("conflict");
    expect(f.severity).toBe("high");
  });
  it("checks the calcium claim against the drinks threshold", () => {
    expect(find("1-moonbeam-oat-drink", "NUTRIENT_CLAIM").description).toMatch(/15% of the 800mg.*7\.5%/);
  });
  it("every finding cites a regulation", () => {
    for (const s of Object.values(samples)) for (const f of runRules(s)) expect(f.regulation.length).toBeGreaterThan(5);
  });
});

describe("rules engine edge cases", () => {
  it("does not treat a P.S. that adds something new as a contradiction", () => {
    const email = "1. Keep the Organic badge.\nP.S. Please also add a Suitable for vegans badge.";
    expect(runRules({ email, artwork: "" }).filter((f) => f.rule_id.startsWith("PS_OVERRIDE"))).toEqual([]);
  });
  it("needs two different sizes for a pack-size conflict", () => {
    expect(runRules({ email: "Pack size goes from 500g to 450g.", artwork: "Front: 500g ℮" }).map((f) => f.rule_id)).not.toContain("PACK_SIZE_CONFLICT");
  });
  it("does not flag a vegan claim when nothing animal-derived is added", () => {
    expect(runRules({ email: "Please add cane sugar (2%).", artwork: "Front: VEGAN | INGREDIENTS Water, Oats" }).map((f) => f.rule_id)).not.toContain("VEGAN_CLAIM");
  });
  it("accepts a reduced-salt claim at 25% or more", () => {
    const f = runRules({ email: 'Salt is reduced from 2.0g to 1.5g per 100g. Add a "REDUCED SALT" flash.', artwork: "" }).find((x) => x.rule_id === "REDUCED_CLAIM")!;
    expect(f.title).toMatch(/meets/);
  });
  it("does not warn about honey when the infant warning is already on pack", () => {
    const artwork = "INGREDIENTS Oats, Honey | Not suitable for infants under 12 months";
    expect(runRules({ email: "New strapline: loved by toddlers", artwork }).map((f) => f.rule_id)).not.toContain("HONEY_INFANTS");
  });
  it("does not drag a nutrition value into the servings sentence", () => {
    const f = runRules({ email: "Bottle size is changing from 500ml to 470ml.", artwork: "Salt | 2.1g | 0.32g Approx. 38 servings per bottle | 500ml e" }).find((x) => x.rule_id === "SERVINGS_MATHS")!;
    expect(f.servings!.current).toBe("Approx. 38 servings per bottle");
    expect(f.servings!.options[0].text).toBe("Approx. 36 servings per bottle");
  });
  it("handles empty input", () => {
    expect(runRules({ email: "", artwork: "" })).toEqual([]);
  });
});
