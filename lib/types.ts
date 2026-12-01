/** [ymin, xmin, ymax, xmax] normalised to 0-1000 over the full artwork image */
export type Box2D = [number, number, number, number];

export type PanelName = "Front" | "Back" | "Left Side" | "Right Side" | "Top" | "Bottom" | string;

export interface PanelReading {
  panel: PanelName;
  verbatim_text: string;
}

/** Set when a deterministic rule checked this finding (see lib/rules). */
export interface RuleCheck {
  id: string;
  regulation: string;
  /** "confirmed": the AI found it and the rule agrees. "added": only the rule found it. */
  status: "confirmed" | "added";
  /** The rule's own explanation / calculation, shown when it adds detail to the AI's text. */
  note?: string;
}

export interface Conflict {
  id: string;
  title: string;
  description: string;
  sources: string[];
  options: string[];
  allow_custom: boolean;
  box_2d?: Box2D | null;
  rule?: RuleCheck;
  box_source?: "ocr" | "model";
}

export interface HiddenImpact {
  id: string;
  title: string;
  description: string;
  affected_elements: string[];
  severity: "high" | "medium" | "low";
  box_2d?: Box2D | null;
  rule?: RuleCheck;
  box_source?: "ocr" | "model";
}

export interface MissingField {
  key: string;
  label: string;
  placeholder?: string;
}

export interface MissingInfo {
  id: string;
  label: string;
  description: string;
  required: boolean;
  /** If the user may leave it blank and reserve the space instead (e.g. GS1 barcode) */
  allow_reserve?: boolean;
  fields: MissingField[];
  rule?: RuleCheck;
}

export interface AuditResult {
  mode?: "live" | "mock";
  provider?: string;
  model?: string;
  warning?: string;
  summary: string;
  panels_read: PanelReading[];
  conflicts: Conflict[];
  hidden_impacts: HiddenImpact[];
  missing_info: MissingInfo[];
  /** How the rule checks changed this audit. */
  rule_stats?: { findings: number; confirmed: number; added: number };
}

export interface ClarificationAnswers {
  conflicts: Record<string, { choice: string; custom?: string }>;
  missing: Record<string, { values: Record<string, string>; reserve?: boolean }>;
  notes?: string;
}

export type ChangeTag = "Explicit" | "Inferred";

export interface BriefRow {
  id: string;
  element: string;
  current_value: string;
  new_value: string;
  location: string;
  panel: PanelName;
  reason: string;
  tag: ChangeTag;
  source: string;
  box_2d: Box2D | null;
  rule?: RuleCheck;
  /** "ocr": pinned to recognised text on the artwork; "model": the AI's own box */
  box_source?: "ocr" | "model";
}

export interface LockedElement {
  id: string;
  element: string;
  location: string;
  current_value: string;
  box_2d: Box2D | null;
  box_source?: "ocr" | "model";
}

export interface BriefResult {
  mode?: "live" | "mock";
  provider?: string;
  model?: string;
  warning?: string;
  title: string;
  rows: BriefRow[];
  locked_elements: LockedElement[];
  agency_notes: string[];
}

export type RowStatus = "pending" | "accepted" | "rejected";

export interface WorkbenchRow extends BriefRow {
  status: RowStatus;
  manual?: boolean;
}
