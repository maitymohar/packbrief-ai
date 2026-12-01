/**
 * Combine the AI's audit/brief with the deterministic rule findings:
 * an AI finding the rule agrees with is marked "confirmed" (and gets the citation);
 * a rule finding the AI missed is added, marked "added".
 */
import type { AuditResult, BriefResult, BriefRow, Conflict, HiddenImpact, MissingInfo } from "../types";
import { artworkText, runRules, type RuleFinding } from "./index";

const textOf = (x: { title?: string; label?: string; description?: string; affected_elements?: string[] }) =>
  [x.title, x.label, x.description, ...(x.affected_elements ?? [])].filter(Boolean).join(" ");

/** The AI's reading of the panels, plus (if available) the text recognition found. */
const fullText = (panels: { panel: string; verbatim_text: string }[], ocrText = "") =>
  [artworkText(panels), ocrText.trim() && `Recognised text: ${ocrText.trim()}`].filter(Boolean).join(" | ");

export function mergeRulesIntoAudit<T extends AuditResult>(audit: T, email: string, ocrText = ""): T {
  const findings = runRules({ email, artwork: fullText(audit.panels_read ?? [], ocrText) });
  const conflicts: Conflict[] = audit.conflicts.map((c) => ({ ...c }));
  const impacts: HiddenImpact[] = audit.hidden_impacts.map((h) => ({ ...h }));
  const missing: MissingInfo[] = audit.missing_info.map((m) => ({ ...m }));
  let confirmed = 0;
  let added = 0;
  const used = new Set<object>();

  for (const f of findings) {
    const check = { id: f.rule_id, regulation: f.regulation };
    // Look in the matching list first, then the others (a model may file a conflict as an impact).
    const pools: (Conflict | HiddenImpact | MissingInfo)[][] =
      f.kind === "missing" ? [missing, impacts, conflicts] : f.kind === "conflict" ? [conflicts, impacts, missing] : [impacts, conflicts, missing];
    // Same rule from an earlier run → reuse it; otherwise only AI findings can be confirmed
    // (never another rule's addition).
    const candidates = pools.flat().filter((x) => !used.has(x));
    const match =
      candidates.find((x) => x.rule?.id === f.rule_id) ??
      candidates.find((x) => x.rule?.status !== "added" && f.dedupe.test(textOf(x)));
    if (match) {
      used.add(match);
      if (match.rule?.id === f.rule_id && match.rule.status === "added") continue; // already merged earlier
      match.rule = { ...check, status: "confirmed", note: f.description };
      // Put the rule's conclusion (thresholds, maths) into the finding itself, so it reaches the
      // reviewer and the brief prompt even when the AI's wording was vague.
      if (!match.description.includes(f.description)) match.description = `${match.description.trim()}\n\nRule check: ${f.description}`;
      confirmed++;
      continue;
    }
    added++;
    const rule = { ...check, status: "added" as const };
    if (f.kind === "missing") {
      missing.push({
        id: `M-${f.rule_id}`,
        label: f.title,
        description: f.description,
        required: f.severity === "high",
        allow_reserve: f.allow_reserve,
        fields: f.fields ?? [{ key: "value", label: "Value", placeholder: "" }],
        rule,
      });
    } else if (f.kind === "conflict") {
      conflicts.push({
        id: `C-${f.rule_id}`,
        title: f.title,
        description: f.description,
        sources: [`Rule check: ${f.regulation}`],
        options: conflictOptions(f),
        allow_custom: true,
        box_2d: null,
        rule,
      });
    } else {
      impacts.push({ id: `H-${f.rule_id}`, title: f.title, description: f.description, affected_elements: f.affected_elements, severity: f.severity, box_2d: null, rule });
    }
    const pushed = f.kind === "missing" ? missing : f.kind === "conflict" ? conflicts : impacts;
    used.add(pushed[pushed.length - 1]);
  }
  return { ...audit, conflicts, hidden_impacts: impacts, missing_info: missing, rule_stats: { findings: findings.length, confirmed, added } };
}

function conflictOptions(f: RuleFinding): string[] {
  if (f.rule_id === "HONEY_INFANTS") return ["Remove honey from the recipe (keep the age stage)", "Move the age stage to 12 months+ and add the infant warning"];
  if (f.rule_id === "VEGAN_CLAIM") return ["Do not use a vegan claim", "Drop the animal-derived ingredient and keep the vegan claim"];
  return ["Follow the rule check", "Keep the email's instruction (Legal to confirm)"];
}

/**
 * Fix the one thing that is pure arithmetic: the servings statement.
 * Picks the pack size the brief settled on (from its own net-weight rows) and makes sure
 * a servings row exists with the rule's computed text.
 */
export function applyRulesToBrief(brief: BriefResult, email: string, panels: { panel: string; verbatim_text: string }[], ocrText = ""): BriefResult {
  const f = runRules({ email, artwork: fullText(panels, ocrText) }).find((x) => x.rule_id === "SERVINGS_MATHS");
  if (!f?.servings) return brief;
  const { current, options } = f.servings;
  // Prefer the brief's own net-quantity rows; fall back to any new value.
  const sizeRows = brief.rows.filter((r) => /weight|net|volume|size|quantity|contents/i.test(r.element));
  const has = (o: { pack: string }, text: string) => new RegExp(`\\b${o.pack.replace(/(\d)([a-z])/i, "$1\\s*$2")}\\b`, "i").test(text);
  const sizeText = sizeRows.map((r) => r.new_value).join(" ");
  const allNew = brief.rows.map((r) => r.new_value).join(" ");
  const chosen =
    options.length === 1 ? options[0] : options.find((o) => has(o, sizeText)) ?? options.find((o) => has(o, allNew));
  if (!chosen) return brief; // brief didn't settle on a size: leave it to the reviewer
  const check = { id: f.rule_id, regulation: f.regulation };
  const reason = `Calculated by rule check: ${chosen.working}.`;
  const rows = brief.rows.map((r) => ({ ...r }));
  const existing = rows.find((r) => /serving/i.test(`${r.element} ${r.current_value}`) && !/serving size|suggestion|nutrition|column|\bper \d/i.test(r.element));
  if (existing) {
    if (existing.new_value.trim() !== chosen.text) {
      existing.reason = `${reason} (The model wrote "${existing.new_value}".)`;
      existing.new_value = chosen.text;
      existing.rule = { ...check, status: "added", note: reason };
    } else {
      existing.rule = { ...check, status: "confirmed", note: reason };
    }
    return { ...brief, rows };
  }
  const panel = panels.find((p) => p.verbatim_text.includes(current.slice(0, 20)))?.panel ?? "Back";
  const row: BriefRow = {
    id: `R-${f.rule_id}`,
    element: "Servings per pack",
    current_value: current,
    new_value: chosen.text,
    location: `${panel} panel, servings statement`,
    panel,
    reason,
    tag: "Inferred",
    source: "Rule check",
    box_2d: null,
    rule: { ...check, status: "added", note: reason },
  };
  return { ...brief, rows: [...rows, row] };
}
