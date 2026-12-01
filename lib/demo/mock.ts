import type { AuditResult, BriefResult, BriefRow, ClarificationAnswers } from "../types";
import { box } from "./layout";

/** Canned AI output for the Dancing Fish demo, used when no AI provider is configured. */
export const MOCK_AUDIT: AuditResult = {
  summary:
    "Read 4 panels (Front, Back, Left Side, Right Side). The email requests 5 explicit changes. 2 instructions contradict each other, 4 downstream impacts were inferred, and 2 facts are missing before a brief can be written without guessing.",
  panels_read: [
    {
      panel: "Front",
      verbatim_text:
        'Dancing Fish | GRANOLA CO. · EST. 2011 | HONEY ALMOND CRUNCH GRANOLA | HIGH IN FIBRE | WITH 10% ALMONDS | Baked slow, in small batches | Serving suggestion | 500g ℮',
    },
    {
      panel: "Back",
      verbatim_text:
        "INGREDIENTS Wholegrain OATS (55%), Honey (12%), ALMONDS (10%), Sunflower Oil, Desiccated Coconut, Brown Rice Flour, Sea Salt, Natural Vanilla Flavouring, Antioxidant: Rosemary Extract. For allergens, including cereals containing gluten, see ingredients in BOLD. | ALLERGY ADVICE: Contains OATS (gluten) and ALMONDS (tree nuts). May also contain PEANUTS and SESAME due to the manufacturing process. | NUTRITION INFORMATION Typical values per 100g / per 45g serving: Energy 1950kJ / 466kcal, 878kJ / 210kcal; Fat 18.0g, 8.1g; of which saturates 4.2g, 1.9g; Carbohydrate 62.0g, 27.9g; of which sugars 18.5g, 8.3g; Fibre 7.5g, 3.4g; Protein 10.5g, 4.7g; Salt 0.20g, 0.09g | This pack contains approx. 11 servings of 45g | STORAGE Store in a cool, dry place. Once opened, keep in an airtight container. | Best before: see top of pack | RECYCLING BOX Recycle; BAG Recycle with bags at large supermarkets | Net weight: 500g ℮ | Made in the UK by: Dancing Fish Foods Ltd, 12 Harbour Lane, Bristol BS1 4XY, UK. Careline: 0800 123 4567 www.dancingfishfoods.co.uk | 5 012345 678900",
    },
    {
      panel: "Left Side",
      verbatim_text:
        "OUR STORY It started in a tiny harbour kitchen in Bristol, where our founder baked oats with local honey and danced while the trays cooled. Fourteen years on, we still bake every batch slowly, by hand, with the same joy. | dancingfishfoods.co.uk | @dancingfishgranola",
    },
    {
      panel: "Right Side",
      verbatim_text:
        "HOW TO ENJOY Serve 45g with 150ml of cold milk, sprinkle over yogurt, or enjoy by the handful. Serving suggestion pictured on front. | V Suitable for vegetarians | Dancing Fish",
    },
  ],
  conflicts: [
    {
      id: "C1",
      title: "New net weight: 400g or 450g?",
      description:
        'Point 1 says the pack reduces from 500g to 400g, but the P.S. says Ops confirmed 450g. The weight appears on the Front ("500g ℮") and the Back ("Net weight: 500g ℮"), and it drives the servings-per-pack statement.',
      sources: ['Email point 1: "reducing from 500g to 400g"', 'Email P.S.: "actually going to be 450g, not 400g"'],
      options: ["450g (P.S. from Ops, latest instruction)", "400g (original point 1)"],
      allow_custom: true,
      box_2d: box("frontNetWeight"),
    },
    {
      id: "C2",
      title: '"High in Fibre" roundel: change or keep?',
      description:
        'Point 5 asks to change the roundel to "Source of Fibre", but the P.S. says Legal wants it left untouched. Note: the current fibre value (7.5g/100g) meets the "High in Fibre" threshold (≥6g/100g); the new recipe values are not yet known.',
      sources: ['Email point 5: "change ... to Source of Fibre"', 'Email P.S.: "legal says please don\'t touch the High in Fibre roundel"'],
      options: ['Keep "HIGH IN FIBRE" unchanged (Legal, latest instruction)', 'Change to "SOURCE OF FIBRE"'],
      allow_custom: true,
      box_2d: box("frontFibreRoundel"),
    },
  ],
  hidden_impacts: [
    {
      id: "H1",
      title: "Servings-per-pack statement becomes wrong",
      description:
        'The Back states "approx. 11 servings of 45g", calculated from 500g. At 450g this becomes 10 servings; at 400g it becomes approx. 9 (8.9). The email does not mention this line.',
      affected_elements: ["Back: servings statement"],
      severity: "high",
      box_2d: box("backServings"),
    },
    {
      id: "H2",
      title: "Nutrition table is invalidated by the recipe change",
      description:
        "Raising almonds from 10% to 15% and cutting oats from 55% to 50% changes energy, fat, saturates, carbohydrate, sugars, fibre and protein. Every value in both the per 100g and per 45g columns must be re-issued from lab or calculated data.",
      affected_elements: ["Back: nutrition table (per 100g)", "Back: nutrition table (per 45g)"],
      severity: "high",
      box_2d: box("backNutrition"),
    },
    {
      id: "H3",
      title: "New toddler claim needs an infant honey warning",
      description:
        'The product contains honey (12%). Positioning it "from toddlers" means the pack should carry "Not suitable for infants under 12 months" (honey and infant botulism risk). Whole/chopped nuts are also a choking hazard for under-5s, so the agency or Legal should check the claim wording.',
      affected_elements: ["Front: new family claim", "Back: new warning statement"],
      severity: "high",
      box_2d: box("frontFamilyClaimSpace"),
    },
    {
      id: "H4",
      title: "Fibre claim may lose its basis",
      description:
        'If the new recipe drops below 6g fibre per 100g, the "HIGH IN FIBRE" claim can no longer be used. Confirm the new fibre value before the roundel is finalised.',
      affected_elements: ["Front: fibre roundel", "Back: nutrition table (fibre row)"],
      severity: "medium",
      box_2d: box("frontFibreRoundel"),
    },
  ],
  missing_info: [
    {
      id: "M1",
      label: "Updated nutrition values per 100g",
      description:
        "The new recipe (15% almonds) invalidates the current table. PackBrief AI will not invent values: supply the lab-verified figures per 100g. Per 45g values will be calculated from these.",
      required: true,
      fields: [
        { key: "energy_kj", label: "Energy (kJ)", placeholder: "e.g. 1990" },
        { key: "energy_kcal", label: "Energy (kcal)", placeholder: "e.g. 476" },
        { key: "fat", label: "Fat (g)", placeholder: "e.g. 20.1" },
        { key: "saturates", label: "of which saturates (g)", placeholder: "e.g. 4.3" },
        { key: "carbohydrate", label: "Carbohydrate (g)", placeholder: "e.g. 58.9" },
        { key: "sugars", label: "of which sugars (g)", placeholder: "e.g. 18.2" },
        { key: "fibre", label: "Fibre (g)", placeholder: "e.g. 7.9" },
        { key: "protein", label: "Protein (g)", placeholder: "e.g. 11.4" },
        { key: "salt", label: "Salt (g)", placeholder: "e.g. 0.20" },
      ],
    },
    {
      id: "M2",
      label: "New GS1 barcode number",
      description:
        "The email says a new barcode is coming next week. Enter the 13 digits if you have them, or reserve the space so the agency leaves it blank.",
      required: false,
      allow_reserve: true,
      fields: [{ key: "ean13", label: "EAN-13 digits", placeholder: "13 digits from GS1" }],
    },
  ],
};

const fmt = (n: number, dp = 1) => (Number.isFinite(n) ? n.toFixed(dp) : "");

export function buildMockBrief(answers: ClarificationAnswers): BriefResult {
  const weightChoice = answers.conflicts?.C1?.custom?.trim() || answers.conflicts?.C1?.choice || "";
  const weightMatch = weightChoice.match(/(\d{2,4})\s*g/i);
  const grams = weightMatch ? Number(weightMatch[1]) : 450;
  const servings = grams / 45;
  const servingsText = Number.isInteger(servings) ? `${servings}` : `approx. ${Math.round(servings)}`;

  const fibreChoice = answers.conflicts?.C2?.custom?.trim() || answers.conflicts?.C2?.choice || "";
  const changeFibre = /source/i.test(fibreChoice) && !/keep/i.test(fibreChoice);

  const nv = answers.missing?.M1?.values ?? {};
  const has = (k: string) => (nv[k] ?? "").trim() !== "";
  const per45 = (k: string, dp = 1) => (has(k) ? fmt((parseFloat(nv[k]) * 45) / 100, dp) : "");
  const nutritionComplete = ["energy_kj", "energy_kcal", "fat", "saturates", "carbohydrate", "sugars", "fibre", "protein", "salt"].every(has);

  const ean = (answers.missing?.M2?.values?.ean13 ?? "").replace(/\s/g, "");
  const reserveBarcode = answers.missing?.M2?.reserve || ean.length !== 13;

  const rows: BriefRow[] = [
    {
      id: "R1",
      element: "Net weight",
      current_value: "500g ℮",
      new_value: `${grams}g ℮`,
      location: "Front panel, bottom-right",
      panel: "Front",
      reason: `Pack size change. Weight confirmed as ${grams}g in clarification (C1). Keep ℮ mark and minimum 4mm figure height for 200g–1kg packs.`,
      tag: "Explicit",
      source: "Email point 1 + P.S.; Clarification C1",
      box_2d: box("frontNetWeight"),
    },
    {
      id: "R2",
      element: "Net weight",
      current_value: "Net weight: 500g ℮",
      new_value: `Net weight: ${grams}g ℮`,
      location: "Back panel, below servings statement",
      panel: "Back",
      reason: "Same weight change on second location (split into its own row).",
      tag: "Explicit",
      source: "Email point 1 + P.S.; Clarification C1",
      box_2d: box("backNetWeight"),
    },
    {
      id: "R3",
      element: "Servings per pack",
      current_value: "This pack contains approx. 11 servings of 45g",
      new_value: `This pack contains ${servingsText} servings of 45g`,
      location: "Back panel, under nutrition table",
      panel: "Back",
      reason: `Downstream maths: ${grams}g ÷ 45g = ${servings.toFixed(1)} servings. Not mentioned in the email.`,
      tag: "Inferred",
      source: "Hidden impact H1",
      box_2d: box("backServings"),
    },
    {
      id: "R4",
      element: "Almond callout",
      current_value: "WITH 10% ALMONDS",
      new_value: "WITH 15% ALMONDS",
      location: "Front panel, orange pill under illustration",
      panel: "Front",
      reason: "Recipe change: almond content increased to 15%.",
      tag: "Explicit",
      source: "Email point 2",
      box_2d: box("frontAlmondCallout"),
    },
    {
      id: "R5",
      element: "Ingredients list",
      current_value: "Wholegrain OATS (55%), Honey (12%), ALMONDS (10%), …",
      new_value: "Wholegrain OATS (50%), Honey (12%), ALMONDS (15%), … (rest unchanged)",
      location: "Back panel, top",
      panel: "Back",
      reason: "QUID percentages updated for oats and almonds. Keep allergens in bold. Ingredient order stays (descending by weight).",
      tag: "Explicit",
      source: "Email point 2",
      box_2d: box("backIngredients"),
    },
    {
      id: "R6",
      element: "Nutrition table (per 100g)",
      current_value:
        "Energy 1950kJ/466kcal · Fat 18.0g · Sat 4.2g · Carb 62.0g · Sugars 18.5g · Fibre 7.5g · Protein 10.5g · Salt 0.20g",
      new_value: nutritionComplete
        ? `Energy ${nv.energy_kj}kJ/${nv.energy_kcal}kcal · Fat ${nv.fat}g · Sat ${nv.saturates}g · Carb ${nv.carbohydrate}g · Sugars ${nv.sugars}g · Fibre ${nv.fibre}g · Protein ${nv.protein}g · Salt ${nv.salt}g`
        : "[AWAITING LAB-VERIFIED VALUES – DO NOT ESTIMATE]",
      location: "Back panel, nutrition table, per 100g column",
      panel: "Back",
      reason: "Recipe change invalidates all values. Values supplied by product team in clarification (M1).",
      tag: "Inferred",
      source: "Hidden impact H2; Clarification M1",
      box_2d: box("backNutrition"),
    },
    {
      id: "R7",
      element: "Nutrition table (per 45g serving)",
      current_value:
        "878kJ/210kcal · Fat 8.1g · Sat 1.9g · Carb 27.9g · Sugars 8.3g · Fibre 3.4g · Protein 4.7g · Salt 0.09g",
      new_value: nutritionComplete
        ? `${per45("energy_kj", 0)}kJ/${per45("energy_kcal", 0)}kcal · Fat ${per45("fat")}g · Sat ${per45("saturates")}g · Carb ${per45("carbohydrate")}g · Sugars ${per45("sugars")}g · Fibre ${per45("fibre")}g · Protein ${per45("protein")}g · Salt ${per45("salt", 2)}g`
        : "[AWAITING LAB-VERIFIED VALUES – DO NOT ESTIMATE]",
      location: "Back panel, nutrition table, per 45g column",
      panel: "Back",
      reason: "Calculated as per 100g × 0.45 from the supplied values. Product team to sign off rounding.",
      tag: "Inferred",
      source: "Hidden impact H2; Clarification M1",
      box_2d: box("backNutrition"),
    },
    {
      id: "R8",
      element: "Front-of-pack strapline",
      current_value: "Baked slow, in small batches",
      new_value: "The whole family's favourite – from toddlers to grandparents!",
      location: "Front panel, below almond callout",
      panel: "Front",
      reason: "Marketing claim requested. Legal to confirm wording given nut choking risk for under-5s.",
      tag: "Explicit",
      source: "Email point 3",
      box_2d: box("frontFamilyClaimSpace"),
    },
    {
      id: "R9",
      element: "Infant honey warning (new)",
      current_value: "(not present)",
      new_value: "Not suitable for infants under 12 months.",
      location: "Back panel, directly below allergy advice box",
      panel: "Back",
      reason: "Product contains honey (12%) and is now positioned for toddlers, so an infant warning is needed.",
      tag: "Inferred",
      source: "Hidden impact H3",
      box_2d: box("backAllergens"),
    },
    {
      id: "R10",
      element: "Barcode",
      current_value: "5 012345 678900",
      new_value: reserveBarcode ? "[LEAVE BLANK - RESERVED FOR GS1 BARCODE]" : ean,
      location: "Back panel, bottom-right",
      panel: "Back",
      reason: reserveBarcode
        ? "New GS1 barcode pending. Remove old barcode and digits and keep the quiet zone clear. Do not reuse old digits."
        : "New GS1 barcode supplied in clarification (M2).",
      tag: "Explicit",
      source: reserveBarcode ? "Email point 4; Clarification M2 (reserved)" : "Email point 4; Clarification M2",
      box_2d: box("backBarcode"),
    },
  ];

  if (changeFibre) {
    rows.push({
      id: "R11",
      element: "Fibre claim roundel",
      current_value: "HIGH IN FIBRE",
      new_value: "SOURCE OF FIBRE",
      location: "Front panel, right of illustration",
      panel: "Front",
      reason: "Claim downgraded per clarification C2.",
      tag: "Explicit",
      source: "Email point 5; Clarification C2",
      box_2d: box("frontFibreRoundel"),
    });
  }

  const locked = [
    { id: "L1", element: "Brand logo", location: "Front panel, top", current_value: "Dancing Fish · GRANOLA CO. · EST. 2011", box_2d: box("frontLogo") },
    { id: "L2", element: "Product name", location: "Front panel, centre", current_value: "HONEY ALMOND CRUNCH GRANOLA", box_2d: box("frontProductName") },
    ...(changeFibre
      ? []
      : [{ id: "L3", element: "Fibre claim roundel", location: "Front panel, right of illustration", current_value: "HIGH IN FIBRE (Legal hold)", box_2d: box("frontFibreRoundel") }]),
    {
      id: "L4",
      element: "Allergy advice box",
      location: "Back panel, below ingredients",
      current_value: "ALLERGY ADVICE: Contains OATS (gluten) and ALMONDS (tree nuts). May also contain PEANUTS and SESAME…",
      box_2d: box("backAllergens"),
    },
    { id: "L5", element: "Storage instructions", location: "Back panel, right column", current_value: "Store in a cool, dry place. Once opened, keep in an airtight container.", box_2d: box("backStorage") },
    { id: "L6", element: "Recycling marks", location: "Back panel, right column", current_value: "BOX Recycle · BAG Recycle with bags at large supermarkets", box_2d: box("backRecycling") },
    { id: "L7", element: "Manufacturer address", location: "Back panel, bottom-left", current_value: "Dancing Fish Foods Ltd, 12 Harbour Lane, Bristol BS1 4XY, UK…", box_2d: box("backAddress") },
    { id: "L8", element: "Vegetarian mark", location: "Right side panel", current_value: "V Suitable for vegetarians", box_2d: box("rightVeg") },
    { id: "L9", element: "Our Story copy", location: "Left side panel", current_value: "OUR STORY It started in a tiny harbour kitchen in Bristol…", box_2d: box("leftStory") },
  ];

  const agency_notes = [
    `Revised artwork due 20 December; print deadline 15 January.`,
    "The allergy advice box itself is locked. Add the new infant warning as a separate line below it, without changing the box.",
    nutritionComplete ? "Nutrition values supplied by the product team. Do not re-round without sign-off." : "Nutrition values outstanding. Leave placeholders and do not release for print.",
  ];
  if (answers.notes?.trim()) agency_notes.push(`Product team note: ${answers.notes.trim()}`);

  return {
    title: "Artwork Revision Brief – Dancing Fish Honey Almond Crunch Granola (Q1 relaunch)",
    rows,
    locked_elements: locked,
    agency_notes,
  };
}
