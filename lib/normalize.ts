/**
 * Server-side clean-up of model output: models sometimes omit fields, return null/numbers
 * where text is expected, or reuse ids. Everything the UI renders goes through here first.
 */
import type { AuditResult, BriefResult, BriefRow, Conflict, HiddenImpact, LockedElement, MissingInfo, PanelReading } from "./types";

/** Coerce any value to display text. */
export function str(v: unknown, fallback = ""): string {
  if (typeof v === "string") return v;
  if (v === null || v === undefined) return fallback;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  try {
    return JSON.stringify(v);
  } catch {
    return fallback;
  }
}

export function strList(v: unknown): string[] {
  return Array.isArray(v) ? v.map((x) => str(x)).filter((s) => s.trim() !== "") : [];
}

const objList = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object") : [];

/** Give every item a non-empty id that is unique across `seen` (shared across lists so hover/keys never collide). */
function assignIds<T extends { id: string }>(items: T[], prefix: string, seen: Set<string>): T[] {
  return items.map((item, i) => {
    let id = item.id.trim() || `${prefix}${i + 1}`;
    if (seen.has(id)) {
      let n = 2;
      while (seen.has(`${id}-${n}`)) n++;
      id = `${id}-${n}`;
    }
    seen.add(id);
    return { ...item, id };
  });
}

/** De-duplicate plain strings (for options / affected elements that are used as React keys). */
const uniq = (xs: string[]) => [...new Set(xs)];

export function normalizeAudit(raw: unknown): Omit<AuditResult, "mode" | "provider" | "model" | "warning"> {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const seen = new Set<string>();

  const panels: PanelReading[] = objList(r.panels_read).map((p, i) => ({ panel: str(p.panel, `Panel ${i + 1}`), verbatim_text: str(p.verbatim_text) }));

  const conflicts: Conflict[] = assignIds(
    objList(r.conflicts).map((c) => ({
      id: str(c.id),
      title: str(c.title, "Conflict"),
      description: str(c.description),
      sources: strList(c.sources),
      options: uniq(strList(c.options)),
      allow_custom: c.allow_custom !== false,
      box_2d: (c.box_2d ?? null) as Conflict["box_2d"],
    })),
    "C",
    seen
  );

  const hidden: HiddenImpact[] = assignIds(
    objList(r.hidden_impacts).map((h) => ({
      id: str(h.id),
      title: str(h.title, "Impact"),
      description: str(h.description),
      affected_elements: uniq(strList(h.affected_elements)),
      severity: (h.severity === "high" || h.severity === "low" ? h.severity : "medium") as HiddenImpact["severity"],
      box_2d: (h.box_2d ?? null) as HiddenImpact["box_2d"],
    })),
    "H",
    seen
  );

  const missing: MissingInfo[] = assignIds(
    objList(r.missing_info).map((m) => {
      const keys = new Set<string>();
      const fields = objList(m.fields).map((f, i) => {
        let key = str(f.key).trim() || `field${i + 1}`;
        while (keys.has(key)) key = `${key}_${i + 1}`;
        keys.add(key);
        return { key, label: str(f.label, key), placeholder: str(f.placeholder) };
      });
      return {
        id: str(m.id),
        label: str(m.label, "Missing information"),
        description: str(m.description),
        required: m.required !== false,
        allow_reserve: m.allow_reserve === true,
        fields,
      };
    }),
    "M",
    seen
  );

  return { summary: str(r.summary), panels_read: panels, conflicts, hidden_impacts: hidden, missing_info: missing };
}

export function normalizeBrief(raw: unknown): Omit<BriefResult, "mode" | "provider" | "model" | "warning"> {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const seen = new Set<string>();

  // Small models sometimes repeat the same row; keep the first of identical rows.
  const seenRows = new Set<string>();
  const uniqueRows = objList(r.rows).filter((x) => {
    const key = [x.element, x.current_value, x.new_value, x.location].map((v) => str(v).trim().toLowerCase()).join("\u0001");
    if (seenRows.has(key)) return false;
    seenRows.add(key);
    return true;
  });
  const rows: BriefRow[] = assignIds(
    uniqueRows.map((x) => ({
      id: str(x.id),
      element: str(x.element),
      current_value: str(x.current_value),
      new_value: str(x.new_value),
      location: str(x.location),
      panel: str(x.panel),
      reason: str(x.reason),
      tag: (x.tag === "Inferred" ? "Inferred" : "Explicit") as BriefRow["tag"],
      source: str(x.source),
      box_2d: (x.box_2d ?? null) as BriefRow["box_2d"],
    })),
    "R",
    seen
  );

  const locked: LockedElement[] = assignIds(
    objList(r.locked_elements).map((l) => ({
      id: str(l.id),
      element: str(l.element),
      location: str(l.location),
      current_value: str(l.current_value),
      box_2d: (l.box_2d ?? null) as LockedElement["box_2d"],
    })),
    "L",
    seen
  );

  return { title: str(r.title).trim() || "Artwork Revision Brief", rows, locked_elements: locked, agency_notes: strList(r.agency_notes) };
}

/** Parse a route's JSON body; null means it was not valid JSON (caller returns 400). */
export async function readJSONBody<T>(req: Request): Promise<T | null> {
  try {
    const body = await req.json();
    return body && typeof body === "object" ? (body as T) : null;
  } catch {
    return null;
  }
}
