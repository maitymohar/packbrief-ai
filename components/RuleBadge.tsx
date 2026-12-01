"use client";
import { useState } from "react";
import { Scale, ShieldCheck, ShieldPlus } from "lucide-react";
import type { RuleCheck } from "@/lib/types";

/** Small chip showing that a deterministic rule checked (or found) this item, with its citation. */
export default function RuleBadge({ rule, showNote = true }: { rule?: RuleCheck; showNote?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!rule) return null;
  const added = rule.status === "added";
  const Icon = added ? ShieldPlus : ShieldCheck;
  return (
    <div className="mt-1.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={rule.regulation}
        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
          added ? "bg-emerald-600 text-white" : "bg-emerald-100 text-emerald-800"
        }`}
      >
        <Icon className="h-3 w-3" />
        {added ? "Found by rule check" : "Confirmed by rule check"}
      </button>
      <div className="mt-1 flex items-start gap-1 text-[11px] text-slate-500">
        <Scale className="mt-0.5 h-3 w-3 shrink-0" />
        <span>{rule.regulation}</span>
      </div>
      {showNote && open && rule.note && <p className="mt-1 rounded bg-emerald-50 px-2 py-1 text-[11px] text-emerald-900">{rule.note}</p>}
    </div>
  );
}
