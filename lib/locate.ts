/**
 * Pin findings and brief rows to where their text really is on the artwork, using the words
 * text recognition found (lib/ocr). Model boxes are often rough (small local models return the
 * same box for everything); a text match is exact. Items without a match keep the model's box.
 * Runs in the browser and on the server (no dependencies).
 */
import type { AuditResult, Box2D, BriefRow, LockedElement } from "./types";

export interface Word {
  t: string;
  box: Box2D;
  line: string;
}

/** Fold look-alike characters together so OCR slips ("iL" for "1L", "O" for "0") still match. */
function canon(s: string) {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/℮/g, " e ")
    .toLowerCase()
    .replace(/[il|!]/g, "1")
    .replace(/o/g, "0");
}

export function tokens(s: string): string[] {
  return canon(s)
    .split(/[^a-z0-9%]+/)
    .filter((t) => t.length > 0);
}

function editDistance(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

function similar(a: string, b: string) {
  if (a === b) return true;
  const n = Math.min(a.length, b.length);
  if (n >= 4 && editDistance(a, b) <= 1) return true;
  if (n >= 7 && editDistance(a, b) <= 2) return true;
  return false;
}

const union = (boxes: Box2D[]): Box2D => [
  Math.min(...boxes.map((b) => b[0])),
  Math.min(...boxes.map((b) => b[1])),
  Math.max(...boxes.map((b) => b[2])),
  Math.max(...boxes.map((b) => b[3])),
];

/** Distance (0-1000 units) from a box to a union box; 0 if they touch or overlap. */
function gap(a: Box2D, b: Box2D) {
  const dy = Math.max(0, a[0] - b[2], b[0] - a[2]);
  const dx = Math.max(0, a[1] - b[3], b[1] - a[3]);
  return Math.max(dx, dy);
}

const center = (b: Box2D) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];

interface Match {
  box: Box2D;
  score: number;
  indices: number[];
}

/** Every place the query text appears, best first. */
export function findText(words: Word[], query: string, maxTokens = 12): Match[] {
  const q = tokens(query).slice(0, maxTokens);
  if (!q.length) return [];
  const wt = words.map((w) => tokens(w.t));
  const out: Match[] = [];
  for (let i = 0; i < words.length; i++) {
    // Each OCR word may itself hold several tokens ("500g℮"); walk them all.
    let p = 0;
    let hits = 0;
    const idx: number[] = [];
    let skips = 0;
    let cur: Box2D | null = null;
    for (let j = i; j < words.length && p < q.length && skips <= 2; j++) {
      if (cur && gap(words[j].box, cur) > 60) {
        skips++;
        continue;
      }
      let used = false;
      for (const t of wt[j]) {
        if (p < q.length && similar(t, q[p])) {
          p++;
          hits++;
          used = true;
        } else if (p + 1 < q.length && similar(t, q[p + 1])) {
          p += 2; // one query word was misread or missing
          hits++;
          used = true;
        }
      }
      if (used) {
        idx.push(j);
        cur = cur ? union([cur, words[j].box]) : words[j].box;
      } else if (idx.length === 0) {
        break; // must start on a matching word
      } else skips++;
    }
    if (!idx.length) continue;
    const score = hits / q.length;
    // Short texts must match completely; a lone token must be long enough to be distinctive.
    if (q.length === 1 && q[0].length < 4) continue;
    if (q.length <= 3 ? score < 1 : score < 0.6) continue;
    out.push({ box: union(idx.map((k) => words[k].box)), score, indices: idx });
  }
  // Drop matches that are a sub-span of a better one starting earlier.
  out.sort((a, b) => b.score - a.score || b.indices.length - a.indices.length);
  const kept: Match[] = [];
  for (const m of out) if (!kept.some((k) => m.indices.every((i) => k.indices.includes(i)))) kept.push(m);
  return kept;
}

/** Quoted bits of a finding's text ("500g ℮") are the most reliable things to look for. */
function quotedStrings(...texts: (string | undefined)[]) {
  const out: string[] = [];
  for (const t of texts) for (const m of (t ?? "").matchAll(/["“']([^"”']{3,120})["”']/g)) out.push(m[1]);
  return out;
}

const isPlaceholder = (s: string) => !s.trim() || /^\(?\s*not present|^\[|^\(none|^n\/a$/i.test(s.trim());

/**
 * Give each item the box of its text. Items with the same text get different places
 * (e.g. the Front and Back net weight rows); the model's box, when there is one, breaks ties.
 */
function pin<T extends { box_2d?: Box2D | null; box_source?: "ocr" | "model" }>(items: T[], queries: (item: T) => string[], words: Word[]): T[] {
  const taken: Box2D[] = [];
  const overlaps = (b: Box2D) => taken.some((t) => gap(b, t) === 0 && Math.min(b[2], t[2]) - Math.max(b[0], t[0]) > 2);
  // Most specific text first, so "Net weight: 500g ℮" claims its spot before a bare "500g ℮".
  const order = items.map((it, i) => ({ i, n: Math.max(0, ...queries(it).map((q) => tokens(q).length)) })).sort((a, b) => b.n - a.n);
  const result: T[] = new Array(items.length);
  for (const { i } of order) result[i] = pinOne(items[i]);
  return result;

  function pinOne(item: T): T {
    for (const q of queries(item)) {
      const matches = findText(words, q).filter((m) => !overlaps(m.box));
      if (!matches.length) continue;
      const best = matches.filter((m) => m.score === matches[0].score);
      let chosen = best[0];
      const model = item.box_2d;
      if (model && best.length > 1) {
        const [cy, cx] = center(model);
        chosen = best.reduce((a, b) => {
          const da = Math.hypot(center(a.box)[0] - cy, center(a.box)[1] - cx);
          const db = Math.hypot(center(b.box)[0] - cy, center(b.box)[1] - cx);
          return db < da ? b : a;
        });
      }
      taken.push(chosen.box);
      const pad = 4;
      const box: Box2D = [Math.max(0, chosen.box[0] - pad), Math.max(0, chosen.box[1] - pad), Math.min(1000, chosen.box[2] + pad), Math.min(1000, chosen.box[3] + pad)];
      return { ...item, box_2d: box, box_source: "ocr" as const };
    }
    return item.box_2d ? { ...item, box_source: item.box_source === "ocr" ? "model" : item.box_source ?? "model" } : item;
  }
}

export function pinRows<T extends Pick<BriefRow, "current_value" | "element"> & { box_2d: Box2D | null; box_source?: "ocr" | "model" }>(rows: T[], words: Word[]): T[] {
  if (!words.length) return rows;
  return pin(rows, (r) => (isPlaceholder(r.current_value) ? [] : [r.current_value, ...quotedStrings(r.current_value)]), words);
}

export function pinLocked(locked: LockedElement[], words: Word[]): LockedElement[] {
  if (!words.length) return locked;
  return pin(locked, (l) => (isPlaceholder(l.current_value) ? [] : [l.current_value]), words);
}

export function pinAudit<A extends Pick<AuditResult, "conflicts" | "hidden_impacts">>(audit: A, words: Word[]): A {
  if (!words.length) return audit;
  return {
    ...audit,
    conflicts: pin(audit.conflicts, (c) => quotedStrings(c.description, ...(c.sources ?? [])), words),
    hidden_impacts: pin(audit.hidden_impacts, (h) => quotedStrings(h.description), words),
  };
}

/** How many items ended up pinned to recognised text. */
export function pinnedCount(items: { box_source?: string }[]) {
  return items.filter((i) => i.box_source === "ocr").length;
}
