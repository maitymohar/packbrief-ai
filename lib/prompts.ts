import type { ClarificationAnswers } from "./types";

const SHARED_RULES = `
STRICT RULES (follow all of them):
1. READ EVERY PANEL. The image is a flat packaging artwork / dieline. Identify every panel (Front, Back, Left Side, Right Side, Top, Bottom, Flaps) and read all text on each one VERBATIM, character for character, including small print, symbols (℮, ®, ™), percentages and units.
2. SPLIT MULTI-LOCATION CHANGES. If one change affects text in more than one place (e.g. net weight on the Front AND on the Back), treat each location as a separate item / row.
3. NEVER HALLUCINATE DATA. Never invent nutritional values, percentages, barcode digits, dates, addresses or legal text. If a value is required but not supplied, flag it as missing information. For a barcode that is pending, use exactly: [LEAVE BLANK - RESERVED FOR GS1 BARCODE].
4. BOUNDING BOXES. For every element you reference, return "box_2d" as [ymin, xmin, ymax, xmax] with integers normalised to 0-1000 relative to the FULL image (0,0 = top-left). The box must tightly enclose the element's text or graphic. Use null only if the element does not exist yet AND has no sensible placement area.
5. THINK DOWNSTREAM. Look for consequences the email does not mention: servings-per-pack maths after a weight change, nutrition tables invalidated by recipe changes, QUID % in ingredients, claims that may lose their legal basis (e.g. "High in Fibre" needs >=6g/100g; "Source of" needs >=3g/100g), allergen changes, age warnings (e.g. honey => "Not suitable for infants under 12 months"; whole nuts => choking risk for under-5s), minimum font-height rules for net quantity, ℮ marks, and barcode reuse.
6. DETECT CONFLICTS. If the email contradicts itself (e.g. a P.S. overrides an earlier instruction) or contradicts the artwork or regulation, surface it as a conflict with the competing options. Do not silently pick one.
7. Output ONLY valid JSON matching the schema. No markdown, no commentary.
`;

export const AUDIT_SYSTEM = `You are PackBrief AI, a senior packaging artwork compliance auditor for FMCG/food brands (EU/UK food labelling, FIC 1169/2011 and equivalents). You audit a packaging artwork image against a product team's change-request email BEFORE an agency brief is written.
${SHARED_RULES}`;

export function auditPrompt(email: string) {
  return `PRODUCT TEAM EMAIL:
"""
${email}
"""

TASK: Audit the attached artwork against the email. Return JSON with this exact shape:
{
  "summary": string,                       // 1-3 sentences: panels read, # explicit changes, # conflicts, # impacts, # missing facts
  "panels_read": [ { "panel": string, "verbatim_text": string } ],   // every panel, verbatim, elements separated by " | "
  "conflicts": [ {
      "id": "C1",
      "title": string,                     // short question form
      "description": string,               // what contradicts what, and which pack elements are affected
      "sources": [string],                 // quotes from the email / artwork that conflict
      "options": [string],                 // 2-4 mutually exclusive resolutions, latest instruction first
      "allow_custom": boolean,
      "box_2d": [ymin,xmin,ymax,xmax] | null
  } ],
  "hidden_impacts": [ {
      "id": "H1",
      "title": string,
      "description": string,               // explain the maths / regulation; show calculations
      "affected_elements": [string],       // "Panel: element"
      "severity": "high" | "medium" | "low",
      "box_2d": [ymin,xmin,ymax,xmax] | null
  } ],
  "missing_info": [ {
      "id": "M1",
      "label": string,
      "description": string,               // why it is needed and why you will not guess it
      "required": boolean,
      "allow_reserve": boolean,            // true if the agency can leave a reserved blank instead (e.g. barcode)
      "fields": [ { "key": string, "label": string, "placeholder": string } ]  // one field per value needed (e.g. each nutrient per 100g)
  } ]
}
Use empty arrays when there is nothing to report.`;
}

export const BRIEF_SYSTEM = `You are PackBrief AI, writing the final Artwork Revision Brief that a design agency will execute line by line. Every row must be unambiguous: exact current text, exact new text, exact location.
${SHARED_RULES}`;

/**
 * The audit, trimmed to what the brief needs: findings and the decisions behind them.
 * Panel text, boxes and UI fields are left out (the model has the image), so the findings
 * are never cut off by the length limit.
 */
export function compactAudit(audit: unknown): string {
  if (!audit || typeof audit !== "object") return "(not provided)";
  const a = audit as Record<string, unknown>;
  const list = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);
  const pick = (x: Record<string, unknown>, keys: string[]) => {
    const o: Record<string, unknown> = {};
    for (const k of keys) if (x[k] !== undefined && x[k] !== null && x[k] !== "") o[k] = x[k];
    const rule = x.rule as { id?: string; regulation?: string } | undefined;
    if (rule?.regulation) o.rule_check = rule.regulation;
    return o;
  };
  const compact = {
    summary: a.summary,
    conflicts: list(a.conflicts).map((c) => pick(c, ["id", "title", "description", "options"])),
    hidden_impacts: list(a.hidden_impacts).map((h) => pick(h, ["id", "title", "description", "affected_elements", "severity"])),
    missing_info: list(a.missing_info).map((m) => pick(m, ["id", "label", "description"])),
  };
  return JSON.stringify(compact, null, 1).slice(0, 14000);
}

export function briefPrompt(email: string, answers: ClarificationAnswers, audit?: unknown) {
  return `PRODUCT TEAM EMAIL:
"""
${email}
"""

PRE-BRIEF AUDIT (from step 1, for reference):
${compactAudit(audit)}

USER'S CLARIFICATION ANSWERS (these are authoritative and override the email where they differ):
${JSON.stringify(answers, null, 2)}

TASK: Produce the Artwork Revision Brief for the attached artwork. Return JSON with this exact shape:
{
  "title": string,
  "rows": [ {
      "id": "R1",
      "element": string,                   // e.g. "Net weight"
      "current_value": string,             // VERBATIM from the artwork, or "(not present)" for new elements
      "new_value": string,                 // exact text to set; use clarification answers; never invent numbers
      "location": string,                  // panel + position, e.g. "Front panel, bottom-right"
      "panel": string,                     // Front | Back | Left Side | Right Side | Top | Bottom
      "reason": string,                    // why, including any calculation
      "tag": "Explicit" | "Inferred",      // Explicit = asked for in email; Inferred = downstream impact you detected
      "source": string,                    // e.g. "Email point 1", "Email P.S.", "Clarification C1", "Hidden impact H2"
      "box_2d": [ymin,xmin,ymax,xmax] | null
  } ],
  "locked_elements": [ {                   // everything the agency must NOT change: logo, allergens, recycling marks, storage, address, etc.
      "id": "L1",
      "element": string,
      "location": string,
      "current_value": string,             // verbatim
      "box_2d": [ymin,xmin,ymax,xmax] | null
  } ],
  "agency_notes": [string]                 // deadlines, production cautions, items still outstanding
}
Rules for rows:
- ONE ROW PER LOCATION. Weight on Front and weight on Back are two rows.
- If a required value is still missing after clarification, put "[AWAITING DATA – DO NOT ESTIMATE]" as new_value.
- If the barcode is pending/reserved, new_value must be exactly "[LEAVE BLANK - RESERVED FOR GS1 BARCODE]".
- Include inferred rows for every hidden downstream impact that requires an artwork edit.`;
}
