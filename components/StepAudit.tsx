"use client";
import { useState } from "react";
import { AlertTriangle, ArrowLeft, ChevronDown, FileText, Info, Loader2, OctagonAlert, ScanText, ShieldCheck, Wand2 } from "lucide-react";
import type { AuditResult, ClarificationAnswers } from "@/lib/types";
import ArtworkViewer, { type Region } from "./ArtworkViewer";
import { providerLabel } from "@/lib/provider-labels";
import RuleBadge from "./RuleBadge";
import LoadingText from "./LoadingText";
import { pinnedCount } from "@/lib/locate";

const CUSTOM = "__custom__";

export default function StepAudit({
  audit,
  image,
  answers,
  setAnswers,
  onBack,
  onGenerate,
  loading,
}: {
  audit: AuditResult;
  image: string | null;
  answers: ClarificationAnswers;
  setAnswers: (a: ClarificationAnswers) => void;
  onBack: () => void;
  onGenerate: () => void;
  loading: boolean;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const [showPanels, setShowPanels] = useState(false);

  const regions: Region[] = [
    ...audit.conflicts.map((c) => ({ id: c.id, label: `${c.id} · ${c.title}`, box: c.box_2d ?? null, kind: "conflict" as const })),
    ...audit.hidden_impacts.map((h) => ({ id: h.id, label: `${h.id} · ${h.title}`, box: h.box_2d ?? null, kind: "impact" as const })),
  ];

  const unresolvedConflicts = audit.conflicts.filter((c) => {
    const a = answers.conflicts[c.id];
    return !a?.choice || (a.choice === CUSTOM && !a.custom?.trim());
  }).length;
  const unresolvedMissing = audit.missing_info.filter((m) => {
    if (!m.required) return false;
    const a = answers.missing[m.id];
    if (a?.reserve) return false;
    return m.fields.some((f) => !a?.values?.[f.key]?.trim());
  }).length;

  const setConflict = (id: string, patch: Partial<{ choice: string; custom: string }>) =>
    setAnswers({ ...answers, conflicts: { ...answers.conflicts, [id]: { ...(answers.conflicts[id] ?? { choice: "" }), ...patch } } });
  const setMissing = (id: string, key: string, value: string) => {
    const cur = answers.missing[id] ?? { values: {} };
    setAnswers({ ...answers, missing: { ...answers.missing, [id]: { ...cur, values: { ...cur.values, [key]: value } } } });
  };
  const setReserve = (id: string, reserve: boolean) => {
    const cur = answers.missing[id] ?? { values: {} };
    setAnswers({ ...answers, missing: { ...answers.missing, [id]: { ...cur, reserve } } });
  };

  return (
    <div className="mx-auto grid max-w-[1600px] gap-6 lg:grid-cols-5">
      <aside className="lg:col-span-2">
        <div className="lg:sticky lg:top-24">
          <ArtworkViewer image={image} regions={regions} activeId={hover} title="Artwork" hint={`Hover a conflict or impact to see where it is on the pack${pinnedCount([...audit.conflicts, ...audit.hidden_impacts]) ? ` · ${pinnedCount([...audit.conflicts, ...audit.hidden_impacts])} pinned to recognised text` : ""}`} />
        </div>
      </aside>

      <div className="space-y-5 lg:col-span-3">
        {audit.mode === "live" && audit.model && (
          <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-sm text-teal-900">Generated live by {providerLabel(audit.provider)} ({audit.model}).</div>
        )}
        {audit.warning && (
          <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-sm text-sky-900">{audit.warning}</div>
        )}
        {audit.rule_stats && audit.rule_stats.findings > 0 && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-900">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <b>Compliance rule checks:</b> {audit.rule_stats.findings} issue{audit.rule_stats.findings === 1 ? "" : "s"} found by code.{" "}
              {audit.rule_stats.confirmed} confirmed what the AI reported
              {audit.rule_stats.added > 0 ? (
                <>
                  , <b>{audit.rule_stats.added} added that the AI missed</b>
                </>
              ) : null}
              . Each one cites the regulation it is based on.
            </span>
          </div>
        )}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <ScanText className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
            <div className="flex-1">
              <h2 className="font-semibold">Pre-brief audit</h2>
              <p className="text-sm text-slate-600">{audit.summary}</p>
              <button onClick={() => setShowPanels((v) => !v)} className="mt-2 flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline">
                <ChevronDown className={`h-3.5 w-3.5 transition ${showPanels ? "rotate-180" : ""}`} />
                {showPanels ? "Hide" : "Show"} verbatim text read from {audit.panels_read.length} panel(s)
              </button>
              {showPanels && (
                <div className="mt-2 space-y-2">
                  {audit.panels_read.map((p) => (
                    <div key={p.panel} className="rounded-lg bg-slate-50 p-2 text-xs">
                      <div className="mb-0.5 font-semibold text-slate-700">{p.panel}</div>
                      <div className="whitespace-pre-wrap font-mono text-slate-600">{p.verbatim_text}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* CONFLICTS */}
        <section className="rounded-2xl border border-amber-200 bg-white shadow-sm">
          <header className="flex items-center gap-2 border-b border-amber-100 bg-amber-50/60 px-4 py-3">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            <h3 className="font-semibold">Conflicts Detected</h3>
            <span className="rounded-full bg-amber-500 px-2 py-0.5 text-xs font-bold text-white">{audit.conflicts.length}</span>
            <span className="ml-auto text-xs text-amber-800">Choose one resolution for each conflict</span>
          </header>
          <div className="divide-y divide-slate-100">
            {audit.conflicts.length === 0 && <p className="p-4 text-sm text-slate-500">No conflicts found.</p>}
            {audit.conflicts.map((c) => {
              const a = answers.conflicts[c.id];
              return (
                <div key={c.id} className="p-4" onMouseEnter={() => setHover(c.id)} onMouseLeave={() => setHover(null)}>
                  <div className="mb-1 flex items-center gap-2">
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs font-bold text-amber-800">{c.id}</span>
                    <h4 className="font-medium">{c.title}</h4>
                  </div>
                  <p className="mb-2 text-sm text-slate-600">{c.description}</p>
                  <div className="mb-2"><RuleBadge rule={c.rule} showNote={c.rule?.status === "confirmed"} /></div>
                  {c.sources?.length > 0 && (
                    <ul className="mb-3 space-y-1">
                      {c.sources.map((s, i) => (
                        <li key={i} className="border-l-2 border-amber-300 pl-2 text-xs italic text-slate-500">{s}</li>
                      ))}
                    </ul>
                  )}
                  <div className="space-y-1.5">
                    {c.options.map((o) => (
                      <label key={o} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${a?.choice === o ? "border-amber-400 bg-amber-50" : "border-slate-200 hover:bg-slate-50"}`}>
                        <input type="radio" name={c.id} checked={a?.choice === o} onChange={() => setConflict(c.id, { choice: o })} className="accent-amber-600" />
                        {o}
                      </label>
                    ))}
                    {c.allow_custom !== false && (
                      <label className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${a?.choice === CUSTOM ? "border-amber-400 bg-amber-50" : "border-slate-200 hover:bg-slate-50"}`}>
                        <input type="radio" name={c.id} checked={a?.choice === CUSTOM} onChange={() => setConflict(c.id, { choice: CUSTOM })} className="accent-amber-600" />
                        <span className="shrink-0">Other:</span>
                        <input
                          value={a?.custom ?? ""}
                          onFocus={() => setConflict(c.id, { choice: CUSTOM })}
                          onChange={(e) => setConflict(c.id, { choice: CUSTOM, custom: e.target.value })}
                          placeholder="Type your own resolution"
                          className="flex-1 rounded border border-slate-200 px-2 py-1 text-sm outline-none focus:border-amber-400"
                        />
                      </label>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* HIDDEN IMPACTS */}
        <section className="rounded-2xl border border-blue-200 bg-white shadow-sm">
          <header className="flex items-center gap-2 border-b border-blue-100 bg-blue-50/60 px-4 py-3">
            <Info className="h-5 w-5 text-blue-600" />
            <h3 className="font-semibold">Hidden Downstream Impacts Found</h3>
            <span className="rounded-full bg-blue-600 px-2 py-0.5 text-xs font-bold text-white">{audit.hidden_impacts.length}</span>
            <span className="ml-auto text-xs text-blue-800">Not in the email, but affected on pack</span>
          </header>
          <div className="grid gap-3 p-4 md:grid-cols-2">
            {audit.hidden_impacts.length === 0 && <p className="text-sm text-slate-500">No downstream impacts found.</p>}
            {audit.hidden_impacts.map((h) => (
              <div
                key={h.id}
                onMouseEnter={() => setHover(h.id)}
                onMouseLeave={() => setHover(null)}
                className="rounded-xl border border-slate-200 p-3 transition hover:border-blue-300 hover:shadow"
              >
                <div className="mb-1 flex items-center gap-2">
                  <span className="rounded bg-blue-100 px-1.5 py-0.5 font-mono text-xs font-bold text-blue-800">{h.id}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      h.severity === "high" ? "bg-red-100 text-red-700" : h.severity === "medium" ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {h.severity}
                  </span>
                </div>
                <h4 className="text-sm font-medium">{h.title}</h4>
                <p className="mt-1 text-xs text-slate-600">{h.description}</p>
                <RuleBadge rule={h.rule} showNote={h.rule?.status === "confirmed"} />
                <div className="mt-2 flex flex-wrap gap-1">
                  {h.affected_elements.map((e) => (
                    <span key={e} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">{e}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* MISSING */}
        <section className="rounded-2xl border border-red-200 bg-white shadow-sm">
          <header className="flex items-center gap-2 border-b border-red-100 bg-red-50/60 px-4 py-3">
            <OctagonAlert className="h-5 w-5 text-red-600" />
            <h3 className="font-semibold">Missing Information Required</h3>
            <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">{audit.missing_info.length}</span>
            <span className="ml-auto text-xs text-red-800">PackBrief AI will not guess these</span>
          </header>
          <div className="divide-y divide-slate-100">
            {audit.missing_info.length === 0 && <p className="p-4 text-sm text-slate-500">Nothing missing.</p>}
            {audit.missing_info.map((m) => {
              const a = answers.missing[m.id];
              return (
                <div key={m.id} className="p-4">
                  <div className="mb-1 flex items-center gap-2">
                    <span className="rounded bg-red-100 px-1.5 py-0.5 font-mono text-xs font-bold text-red-800">{m.id}</span>
                    <h4 className="font-medium">{m.label}</h4>
                    {m.required ? (
                      <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">Required</span>
                    ) : (
                      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">Optional</span>
                    )}
                  </div>
                  <p className="mb-3 text-sm text-slate-600">{m.description}</p>
                  {m.rule && <div className="-mt-2 mb-3"><RuleBadge rule={m.rule} showNote={m.rule.status === "confirmed"} /></div>}
                  {m.allow_reserve && (
                    <label className="mb-3 flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={!!a?.reserve} onChange={(e) => setReserve(m.id, e.target.checked)} className="accent-red-600" />
                      Leave blank and reserve the space (e.g. <code className="rounded bg-slate-100 px-1 text-xs">[LEAVE BLANK - RESERVED FOR GS1 BARCODE]</code>)
                    </label>
                  )}
                  <div className={`grid gap-2 sm:grid-cols-2 lg:grid-cols-3 ${a?.reserve ? "pointer-events-none opacity-40" : ""}`}>
                    {m.fields.map((f) => (
                      <label key={f.key} className="text-xs font-medium text-slate-600">
                        {f.label}
                        <input
                          value={a?.values?.[f.key] ?? ""}
                          onChange={(e) => setMissing(m.id, f.key, e.target.value)}
                          placeholder={f.placeholder}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm font-normal outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <label className="text-sm font-medium">
            Anything else for the agency? <span className="font-normal text-slate-400">(optional)</span>
            <textarea
              value={answers.notes ?? ""}
              onChange={(e) => setAnswers({ ...answers, notes: e.target.value })}
              rows={2}
              className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm font-normal outline-none focus:border-teal-500"
              placeholder="e.g. Use Pantone 3292 C for the new strapline"
            />
          </label>
        </section>

        <div className="sticky bottom-0 z-20 -mx-2 flex flex-wrap items-center gap-3 rounded-t-2xl border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
          <button onClick={onBack} className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100">
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
          <div className="text-xs text-slate-500">
            {unresolvedConflicts + unresolvedMissing === 0 ? (
              <span className="text-teal-700">All conflicts resolved and required data supplied.</span>
            ) : (
              <span>
                {unresolvedConflicts > 0 && `${unresolvedConflicts} conflict(s) unresolved. `}
                {unresolvedMissing > 0 && `${unresolvedMissing} required item(s) missing. `}
                Unanswered items will be marked “AWAITING DATA” in the brief.
              </span>
            )}
          </div>
          <button
            onClick={onGenerate}
            disabled={loading}
            className="ml-auto flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 font-semibold text-white shadow-lg shadow-teal-700/20 hover:bg-teal-800 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Wand2 className="h-5 w-5" />}
            {loading ? <LoadingText steps={["Writing brief…", "Splitting changes by location…", "Listing locked elements…", "Checking the servings maths…", "Almost there…"]} every={8000} /> : "Generate Revision Brief"}
            {!loading && <FileText className="h-4 w-4 opacity-70" />}
          </button>
        </div>
      </div>
    </div>
  );
}
