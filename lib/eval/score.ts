/**
 * Score an audit against a product's answer key (expected.json next to its artwork).
 * Each expected issue is a regex tested against every finding's title, description and
 * affected elements; "kind" limits where it may be found (a conflict must be raised as one).
 */
import type { AuditResult } from "../types";

export interface ExpectedIssue {
  id: string;
  label: string;
  /** Case-insensitive regex source */
  match: string;
  kind?: "conflict" | "impact" | "missing" | "any";
}

export interface AnswerKey {
  product: string;
  issues: ExpectedIssue[];
}

export interface Score {
  found: number;
  total: number;
  hits: { id: string; label: string; found: boolean }[];
}

type Finding = { title?: string; label?: string; description?: string; affected_elements?: string[]; options?: string[] };
const text = (f: Finding) => [f.title, f.label, f.description, ...(f.affected_elements ?? []), ...(f.options ?? [])].filter(Boolean).join(" ");

export function scoreAudit(audit: Pick<AuditResult, "conflicts" | "hidden_impacts" | "missing_info">, key: AnswerKey): Score {
  const pools: Record<string, Finding[]> = {
    conflict: audit.conflicts,
    impact: audit.hidden_impacts,
    missing: audit.missing_info,
  };
  const all = [...audit.conflicts, ...audit.hidden_impacts, ...audit.missing_info];
  const hits = key.issues.map((i) => {
    const re = new RegExp(i.match, "is");
    const pool = !i.kind || i.kind === "any" ? all : pools[i.kind];
    return { id: i.id, label: i.label, found: pool.some((f) => re.test(text(f))) };
  });
  return { found: hits.filter((h) => h.found).length, total: hits.length, hits };
}
