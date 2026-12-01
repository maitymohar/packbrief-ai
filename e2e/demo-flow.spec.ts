import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";

const DEMO_PNG = path.join(process.cwd(), "public/demo/dancing-fish-artwork.png");

const NUTRITION: Record<string, string> = {
  "Energy (kJ)": "1990", "Energy (kcal)": "476", "Fat (g)": "20.1", "of which saturates (g)": "4.3",
  "Carbohydrate (g)": "58.9", "of which sugars (g)": "18.2", "Fibre (g)": "7.9", "Protein (g)": "11.4", "Salt (g)": "0.20",
};

async function loadDemoAndAudit(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Load Demo Data/ }).click();
  await expect(page.getByAltText("Artwork preview")).toBeVisible();
  await page.getByRole("button", { name: "Run Artwork Compliance Audit" }).click();
  await expect(page.getByText("Conflicts Detected")).toBeVisible();
}

async function answerAndGenerate(page: Page, weight = /450g/, fibre = /Keep "HIGH IN FIBRE"/) {
  await page.getByLabel(weight).check();
  await page.getByLabel(fibre).check();
  for (const [label, v] of Object.entries(NUTRITION)) await page.getByLabel(label, { exact: true }).fill(v);
  await page.getByLabel(/Leave blank and reserve/).check();
  await expect(page.getByText("All conflicts resolved and required data supplied.")).toBeVisible();
  await page.getByRole("button", { name: /Generate Revision Brief/ }).click();
  await expect(page.getByText(/Locked Elements/)).toBeVisible();
}

/** Row whose Element column starts with `name` (or, for a RegExp/other text, any row containing it). */
const row = (page: Page, name: string) =>
  page.locator("tbody tr").filter({
    has: page.locator("td:nth-child(2)", { hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i") }),
  });
const rowWith = (page: Page, text: string) => page.locator("tbody tr", { hasText: text });

test.describe("Step 1: input screen", () => {
  test("shows header, stepper and disabled audit button when empty", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /PackBrief/ })).toBeVisible();
    for (const s of ["Upload & Email", "Audit & Clarify", "Review & Export Brief"]) await expect(page.getByRole("button", { name: s })).toBeVisible();
    await expect(page.getByRole("button", { name: "Run Artwork Compliance Audit" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Audit & Clarify" })).toBeDisabled();
  });

  test("demo button fills the email and artwork", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /Load Demo Data/ }).click();
    await expect(page.getByAltText("Artwork preview")).toBeVisible();
    await expect(page.getByRole("textbox").first()).toHaveValue(/Honey Almond Crunch/);
    await expect(page.getByRole("button", { name: "Run Artwork Compliance Audit" })).toBeEnabled();
  });

  test("uploads a PNG and can remove it", async ({ page }) => {
    await page.goto("/");
    await page.locator('input[type="file"]').setInputFiles(DEMO_PNG);
    await expect(page.getByAltText("Artwork preview")).toBeVisible();
    await expect(page.getByText("dancing-fish-artwork.png")).toBeVisible();
    await page.getByRole("button", { name: "Remove" }).click();
    await expect(page.getByText("Drag & drop artwork here")).toBeVisible();
  });

  test("rejects a non-image file", async ({ page }) => {
    await page.goto("/");
    await page.locator('input[type="file"]').setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
    await expect(page.getByText("Please upload a PNG, JPG or WEBP image.")).toBeVisible();
  });
});

test.describe("Step 2: audit & clarify", () => {
  test("shows the three cards with conflicts, impacts and missing info", async ({ page }) => {
    await loadDemoAndAudit(page);
    await expect(page.getByText("Hidden Downstream Impacts Found")).toBeVisible();
    await expect(page.getByText("Missing Information Required")).toBeVisible();
    await expect(page.getByText("New net weight: 400g or 450g?")).toBeVisible();
    await expect(page.getByText(/infant honey warning/i)).toBeVisible();
    await expect(page.getByText(/2 conflict\(s\) unresolved/)).toBeVisible();
  });

  test("hovering an impact highlights it on the artwork", async ({ page }) => {
    await loadDemoAndAudit(page);
    await page.getByText("Servings-per-pack statement becomes wrong").hover();
    await expect(page.getByText("H1 · Servings-per-pack statement becomes wrong")).toBeVisible();
  });

  test("shows the verbatim panel text", async ({ page }) => {
    await loadDemoAndAudit(page);
    await page.getByRole("button", { name: /verbatim text read from 4 panel/ }).click();
    await expect(page.getByText(/This pack contains approx\. 11 servings of 45g/).first()).toBeVisible();
  });

  test("back button returns to step 1 with inputs kept", async ({ page }) => {
    await loadDemoAndAudit(page);
    await page.getByRole("button", { name: "Back" }).click();
    await expect(page.getByAltText("Artwork preview")).toBeVisible();
  });
});

test.describe("Step 3: revision brief workbench", () => {
  test("generates a brief with recalculated values and separate weight rows", async ({ page }) => {
    await loadDemoAndAudit(page);
    await answerAndGenerate(page);
    await expect(row(page, "Net weight")).toHaveCount(2);
    await expect(row(page, "Servings per pack")).toContainText("This pack contains 10 servings of 45g");
    await expect(row(page, "Nutrition table (per 45g")).toContainText("896kJ/214kcal");
    await expect(row(page, "Barcode")).toContainText("[LEAVE BLANK - RESERVED FOR GS1 BARCODE]");
    await expect(row(page, "Infant honey warning")).toContainText("Not suitable for infants under 12 months.");
    await expect(page.getByText("Fibre claim roundel")).toBeVisible(); // locked, not a change row
    await expect(row(page, "Fibre claim roundel")).toHaveCount(0);
  });

  test("400g and Source of Fibre choices change the brief", async ({ page }) => {
    await loadDemoAndAudit(page);
    await answerAndGenerate(page, /400g/, /Change to "SOURCE OF FIBRE"/);
    await expect(row(page, "Servings per pack")).toContainText("approx. 9 servings");
    await expect(row(page, "Fibre claim roundel")).toContainText("SOURCE OF FIBRE");
  });

  test("hovering a row draws the highlight label on the artwork", async ({ page }) => {
    await loadDemoAndAudit(page);
    await answerAndGenerate(page);
    await row(page, "Almond callout").hover();
    await expect(page.getByText("Almond callout: WITH 15% ALMONDS")).toBeVisible();
    await page.getByText("Storage instructions").hover();
    await expect(page.getByText("DO NOT CHANGE · Storage instructions")).toBeVisible();
  });

  test("accept, reject, edit and add manual change", async ({ page }) => {
    await loadDemoAndAudit(page);
    await answerAndGenerate(page);

    await row(page, "Almond callout").getByTitle("Accept").click();
    await expect(row(page, "Almond callout")).toContainText("accepted");

    await row(page, "Front-of-pack strapline").getByTitle("Reject").click();
    await expect(row(page, "Front-of-pack strapline")).toContainText("rejected");
    await row(page, "Front-of-pack strapline").getByTitle("Restore").click();
    await expect(row(page, "Front-of-pack strapline")).toContainText("pending");

    await row(page, "Ingredients list").getByTitle("Edit").click();
    await page.getByPlaceholder("New text").fill("Wholegrain OATS (49%), Honey (12%), ALMONDS (15%)");
    await page.getByTitle("Save").click();
    await expect(row(page, "Ingredients list")).toContainText("OATS (49%)");
    await expect(row(page, "Ingredients list")).toContainText("accepted");

    await page.getByRole("button", { name: "Add Manual Change" }).first().click();
    await page.getByPlaceholder("Element").fill("Best before");
    await page.getByPlaceholder("New text").fill("Best before end: see base");
    await page.getByTitle("Save").click();
    await expect(rowWith(page, "Best before end: see base")).toContainText("Manual");

    await page.getByRole("button", { name: /Accepted \(3\)/ }).click();
  });

  test("accept all, copy markdown, download JSON and markdown, open print view", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await loadDemoAndAudit(page);
    await answerAndGenerate(page);
    await page.getByRole("button", { name: "Accept all pending" }).click();
    await expect(page.getByText(/0 pending/)).toBeVisible();

    await page.getByRole("button", { name: /^Accepted \(/ }).click();
    await page.getByRole("button", { name: "Copy as Markdown Table" }).click();
    await expect(page.getByText("Markdown table copied")).toBeVisible();
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    expect(clip).toContain("| # | Status | Element |");
    expect(clip).toContain("WITH 15% ALMONDS");

    const [jsonDl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: ".json" }).click()]);
    const json = JSON.parse(fs.readFileSync((await jsonDl.path())!, "utf8"));
    expect(json.changes.length).toBeGreaterThanOrEqual(10);
    expect(json.do_not_change.length).toBeGreaterThan(0);

    const [mdDl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: ".md" }).click()]);
    expect(fs.readFileSync((await mdDl.path())!, "utf8")).toContain("Locked elements");

    const [popup] = await Promise.all([page.waitForEvent("popup"), page.getByRole("button", { name: /Download Clean Agency Brief/ }).click()]);
    await expect(popup.getByRole("heading", { level: 1 })).toContainText("Artwork Revision Brief");
    await expect(popup.getByText("Do not change (locked elements)")).toBeVisible();
  });

  test("stepper lets you go back to step 2 and keeps answers", async ({ page }) => {
    await loadDemoAndAudit(page);
    await answerAndGenerate(page);
    await page.getByRole("button", { name: "Audit & Clarify" }).click();
    await expect(page.getByLabel(/450g/)).toBeChecked();
  });
});

test.describe("Winning features", () => {
  test("rule checks confirm the AI's findings and cite regulations", async ({ page }) => {
    await loadDemoAndAudit(page);
    await expect(page.getByText(/Compliance rule checks:/)).toBeVisible();
    await expect(page.getByText(/6 confirmed what the AI reported/)).toBeVisible();
    await expect(page.getByRole("button", { name: /Confirmed by rule check/ }).first()).toBeVisible();
    await expect(page.getByText(/infant botulism/i).first()).toBeVisible();
  });

  test("brief marks the servings row as checked by a rule", async ({ page }) => {
    await loadDemoAndAudit(page);
    await answerAndGenerate(page);
    await expect(row(page, "Servings per pack")).toContainText("Confirmed by rule check");
    await expect(row(page, "Servings per pack")).toContainText("Annex XV");
  });

  test("More samples menu loads another product", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /More samples/ }).click();
    await page.getByRole("menuitem", { name: /Ember & Oak BBQ Sauce/ }).click();
    await expect(page.getByAltText("Artwork preview")).toBeVisible();
    await expect(page.getByRole("textbox").first()).toHaveValue(/Smoky Chipotle BBQ/);
    await expect(page.getByText("ember-oak-bbq-500ml-label.png")).toBeVisible();
  });

  test("reads the artwork's text on upload and pins locations to it", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /Load Demo Data/ }).click();
    await expect(page.getByText(/Text recognition: \d+ words found/)).toBeVisible({ timeout: 60_000 });
    await page.getByRole("button", { name: "Run Artwork Compliance Audit" }).click();
    await expect(page.getByText(/pinned to recognised text/)).toBeVisible();
  });

  test("exports a marked-up artwork PNG", async ({ page }) => {
    await loadDemoAndAudit(page);
    await answerAndGenerate(page);
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Marked-up artwork" }).click()]);
    expect(dl.suggestedFilename()).toBe("marked-up-artwork.png");
    const bytes = fs.readFileSync((await dl.path())!);
    expect(bytes.subarray(1, 4).toString()).toBe("PNG");
    expect(bytes.length).toBeGreaterThan(50_000);
  });
});

test("no console errors during the full flow", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await loadDemoAndAudit(page);
  await answerAndGenerate(page);
  expect(errors).toEqual([]);
});
