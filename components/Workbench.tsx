"use client";
import { useMemo, useState } from "react";
import {
  Ban, Check, CheckCheck, ClipboardCopy, Download, FileJson, FileText, ImageDown, Lock, Pencil, Plus, Printer, RotateCcw, Save, Trash2, X,
} from "lucide-react";
import type { BriefResult, LockedElement, WorkbenchRow } from "@/lib/types";
import ArtworkViewer, { type Region } from "./ArtworkViewer";
import { providerLabel } from "@/lib/provider-labels";
import RuleBadge from "./RuleBadge";
import { briefMarkupItems, renderMarkedArtwork } from "@/lib/markup";
import { pinnedCount } from "@/lib/locate";
import { briefToCleanJSON, briefToMarkdown, download, openPrintView, rowsToMarkdownTable } from "@/lib/export";

export default function Workbench({
  brief,
  rows,
  setRows,
  image,
}: {
  brief: BriefResult;
  rows: WorkbenchRow[];
  setRows: (r: WorkbenchRow[]) => void;
  image: string | null;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const [editing, setEditing] = useState<Record<string, Pick<WorkbenchRow, "current_value" | "new_value" | "location" | "element">>>({});
  const [filter, setFilter] = useState<"accepted" | "all">("all");
  const [toast, setToast] = useState<string | null>(null);

  const locked: LockedElement[] = brief.locked_elements;
  const pinned = pinnedCount([...rows, ...locked]);

  const regions: Region[] = useMemo(
    () => [
      ...rows.map((r) => ({
        id: r.id,
        label: `${r.element}: ${r.new_value}`.slice(0, 90),
        box: r.box_2d,
        kind: r.manual ? ("manual" as const) : r.tag === "Inferred" ? ("inferred" as const) : ("explicit" as const),
      })),
      ...locked.map((l) => ({ id: l.id, label: `🔒 DO NOT CHANGE · ${l.element}`, box: l.box_2d, kind: "locked" as const })),
    ],
    [rows, locked]
  );

  const counts = {
    accepted: rows.filter((r) => r.status === "accepted").length,
    rejected: rows.filter((r) => r.status === "rejected").length,
    pending: rows.filter((r) => r.status === "pending").length,
  };

  const exportRows = filter === "accepted" ? rows.filter((r) => r.status === "accepted") : rows.filter((r) => r.status !== "rejected");

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 2200);
  };

  const update = (id: string, patch: Partial<WorkbenchRow>) => setRows(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const startEdit = (r: WorkbenchRow) =>
    setEditing({ ...editing, [r.id]: { element: r.element, current_value: r.current_value, new_value: r.new_value, location: r.location } });
  const saveEdit = (id: string) => {
    update(id, { ...editing[id], status: "accepted" });
    const { [id]: _, ...rest } = editing;
    void _;
    setEditing(rest);
  };
  const cancelEdit = (id: string) => {
    const { [id]: _, ...rest } = editing;
    void _;
    setEditing(rest);
    const row = rows.find((r) => r.id === id);
    if (row?.manual && !row.element && !row.new_value) setRows(rows.filter((r) => r.id !== id));
  };
  const addManual = () => {
    const id = `M${Date.now().toString(36)}`;
    const row: WorkbenchRow = {
      id, element: "", current_value: "", new_value: "", location: "", panel: "", reason: "Manual change added by reviewer",
      tag: "Explicit", source: "Manual", box_2d: null, status: "pending", manual: true,
    };
    setRows([...rows, row]);
    setEditing({ ...editing, [id]: { element: "", current_value: "", new_value: "", location: "" } });
  };

  const md = () => briefToMarkdown(brief.title, exportRows, locked, brief.agency_notes);

  /** Artwork with numbered boxes matching the exported rows (1..n) and locked elements (L1..n). */
  const markedArtwork = async () => (image ? renderMarkedArtwork(image, briefMarkupItems(exportRows, locked)) : null);

  return (
    <div className="mx-auto flex max-w-[1800px] flex-col gap-6 lg:flex-row">
      {/* LEFT 40% */}
      <aside className="lg:w-[40%] lg:shrink-0">
        <div className="lg:sticky lg:top-24">
          <ArtworkViewer
            image={image}
            regions={regions}
            activeId={hover}
            hint={`Hover a row to locate it on the pack${pinned ? ` · ${pinned} of ${regions.length} pinned to recognised text` : ""}`}
          />
        </div>
      </aside>

      {/* RIGHT 60% */}
      <div className="min-w-0 space-y-5 lg:w-[60%]">
        {brief.mode === "live" && brief.model && (
          <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-sm text-teal-900">Generated live by {providerLabel(brief.provider)} ({brief.model}).</div>
        )}
        {brief.warning && <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-sm text-sky-900">{brief.warning}</div>}

        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">{brief.title}</h2>
            <p className="text-xs text-slate-500">
              {rows.length} change lines · <span className="text-emerald-700">{counts.accepted} accepted</span> ·{" "}
              <span className="text-slate-600">{counts.pending} pending</span> · <span className="text-red-600">{counts.rejected} rejected</span>
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setRows(rows.map((r) => (r.status === "pending" ? { ...r, status: "accepted" } : r)))}
              className="flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <CheckCheck className="h-4 w-4" /> Accept all pending
            </button>
            <button onClick={addManual} className="flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700">
              <Plus className="h-4 w-4" /> Add Manual Change
            </button>
          </div>
        </div>

        {/* TABLE */}
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Element</th>
                <th className="px-3 py-2">Current Value</th>
                <th className="px-3 py-2">New Value</th>
                <th className="px-3 py-2">Location</th>
                <th className="px-3 py-2">Reason &amp; Tag</th>
                <th className="px-3 py-2">Source</th>
                <th className="sticky right-0 bg-slate-50 px-3 py-2 text-right shadow-[-6px_0_8px_-6px_rgba(0,0,0,0.12)]">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => {
                const e = editing[r.id];
                return (
                  <tr
                    key={r.id}
                    onMouseEnter={() => setHover(r.id)}
                    onMouseLeave={() => setHover(null)}
                    className={`align-top transition ${hover === r.id ? "bg-teal-50/60" : ""} ${r.status === "rejected" ? "opacity-50" : ""}`}
                  >
                    <td className="px-3 py-2">
                      <StatusPill status={r.status} />
                    </td>
                    <td className="px-3 py-2 font-medium">
                      {e ? <Field value={e.element} onChange={(v) => setEditing({ ...editing, [r.id]: { ...e, element: v } })} placeholder="Element" /> : r.element}
                    </td>
                    <td className={`max-w-[200px] px-3 py-2 text-slate-600 ${r.status === "rejected" ? "" : "line-through decoration-red-300"}`}>
                      {e ? <Field area value={e.current_value} onChange={(v) => setEditing({ ...editing, [r.id]: { ...e, current_value: v } })} placeholder="Current text on pack" /> : r.current_value}
                    </td>
                    <td className="max-w-[220px] px-3 py-2 font-semibold text-teal-800">
                      {e ? <Field area value={e.new_value} onChange={(v) => setEditing({ ...editing, [r.id]: { ...e, new_value: v } })} placeholder="New text" /> : <NewValue v={r.new_value} />}
                    </td>
                    <td className="max-w-[150px] px-3 py-2 text-xs text-slate-600">
                      {e ? <Field value={e.location} onChange={(v) => setEditing({ ...editing, [r.id]: { ...e, location: v } })} placeholder="Panel, position" /> : r.location}
                    </td>
                    <td className="max-w-[240px] px-3 py-2 text-xs text-slate-600">
                      <span
                        className={`mb-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          r.manual ? "bg-cyan-100 text-cyan-800" : r.tag === "Inferred" ? "bg-violet-100 text-violet-800" : "bg-indigo-100 text-indigo-800"
                        }`}
                      >
                        {r.manual ? "Manual" : r.tag}
                      </span>
                      <div>{r.reason}</div>
                      <RuleBadge rule={r.rule} showNote={false} />
                    </td>
                    <td className="max-w-[130px] px-3 py-2 text-xs text-slate-500">{r.source}</td>
                    <td className={`sticky right-0 px-2 py-2 shadow-[-6px_0_8px_-6px_rgba(0,0,0,0.12)] ${hover === r.id ? "bg-teal-50" : "bg-white"}`}>
                      <div className="flex justify-end gap-1">
                        {e ? (
                          <>
                            <IconBtn title="Save" onClick={() => saveEdit(r.id)} className="text-emerald-700 hover:bg-emerald-50"><Save className="h-4 w-4" /></IconBtn>
                            <IconBtn title="Cancel" onClick={() => cancelEdit(r.id)} className="text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></IconBtn>
                          </>
                        ) : (
                          <>
                            <IconBtn title="Accept" onClick={() => update(r.id, { status: "accepted" })} className={r.status === "accepted" ? "bg-emerald-600 text-white" : "text-emerald-700 hover:bg-emerald-50"}><Check className="h-4 w-4" /></IconBtn>
                            <IconBtn title="Edit" onClick={() => startEdit(r)} className="text-slate-600 hover:bg-slate-100"><Pencil className="h-4 w-4" /></IconBtn>
                            {r.status === "rejected" ? (
                              <IconBtn title="Restore" onClick={() => update(r.id, { status: "pending" })} className="text-slate-600 hover:bg-slate-100"><RotateCcw className="h-4 w-4" /></IconBtn>
                            ) : (
                              <IconBtn title="Reject" onClick={() => update(r.id, { status: "rejected" })} className="text-red-600 hover:bg-red-50"><Ban className="h-4 w-4" /></IconBtn>
                            )}
                            {r.manual && (
                              <IconBtn title="Delete" onClick={() => setRows(rows.filter((x) => x.id !== r.id))} className="text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" /></IconBtn>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <button onClick={addManual} className="flex w-full items-center justify-center gap-1 border-t border-dashed border-slate-200 py-2 text-sm font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-800">
            <Plus className="h-4 w-4" /> Add Manual Change
          </button>
        </div>

        {/* LOCKED */}
        <section className="rounded-2xl border-2 border-red-200 bg-red-50/40 p-4">
          <h3 className="mb-1 flex items-center gap-2 font-semibold text-red-900">
            <Lock className="h-5 w-5" /> Locked Elements – “Do Not Change”
          </h3>
          <p className="mb-3 text-xs text-red-800/80">The agency must leave these exactly as they are on the current artwork.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {locked.map((l) => (
              <div
                key={l.id}
                onMouseEnter={() => setHover(l.id)}
                onMouseLeave={() => setHover(null)}
                className={`rounded-lg border bg-white p-2.5 text-sm transition ${hover === l.id ? "border-red-400 shadow" : "border-red-100"}`}
              >
                <div className="flex items-center gap-1.5 font-medium">
                  <Lock className="h-3.5 w-3.5 text-red-500" /> {l.element}
                </div>
                <div className="text-xs text-slate-500">{l.location}</div>
                <div className="mt-1 line-clamp-2 font-mono text-xs text-slate-600">{l.current_value}</div>
              </div>
            ))}
          </div>
        </section>

        {brief.agency_notes?.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
            <h3 className="mb-2 font-semibold">Agency notes</h3>
            <ul className="list-disc space-y-1 pl-5 text-slate-600">
              {brief.agency_notes.map((n, i) => <li key={i}>{n}</li>)}
            </ul>
          </section>
        )}

        {/* EXPORT BAR */}
        <div className="no-print sticky bottom-0 z-20 flex flex-wrap items-center gap-2 rounded-t-2xl border border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.15)] backdrop-blur">
          <div className="flex rounded-lg border border-slate-200 p-0.5 text-xs font-semibold">
            {(["accepted", "all"] as const).map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={`rounded-md px-3 py-1.5 ${filter === f ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
                {f === "accepted" ? `Accepted (${counts.accepted})` : `All (${rows.length - counts.rejected})`}
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-400">{filter === "all" ? "Rejected rows are always excluded" : ""}</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <ExportBtn
              onClick={async () => {
                await navigator.clipboard.writeText(rowsToMarkdownTable(exportRows));
                flash("Markdown table copied");
              }}
            >
              <ClipboardCopy className="h-4 w-4" /> Copy as Markdown Table
            </ExportBtn>
            <ExportBtn onClick={() => download("agency-brief.md", md(), "text/markdown")}>
              <FileText className="h-4 w-4" /> .md
            </ExportBtn>
            <ExportBtn onClick={() => download("agency-brief.json", briefToCleanJSON(brief.title, exportRows, locked, brief.agency_notes), "application/json")}>
              <FileJson className="h-4 w-4" /> .json
            </ExportBtn>
            <ExportBtn
              onClick={async () => {
                try {
                  const url = await markedArtwork();
                  if (!url) return flash("No artwork to mark up");
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "marked-up-artwork.png";
                  a.click();
                } catch (e) {
                  flash((e as Error).message);
                }
              }}
            >
              <ImageDown className="h-4 w-4" /> Marked-up artwork
            </ExportBtn>
            <button
              onClick={async () => {
                let marked: string | null = null;
                try {
                  marked = await markedArtwork();
                } catch {
                  /* fall back to the plain artwork */
                }
                openPrintView(brief.title, exportRows, locked, brief.agency_notes, marked ?? image, !!marked);
              }}
              className="flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              <Download className="h-4 w-4" /> Download Clean Agency Brief <Printer className="h-3.5 w-3.5 opacity-70" />
            </button>
          </div>
        </div>
        {toast && <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-sm text-white shadow-lg">{toast}</div>}
      </div>
    </div>
  );
}

function StatusPill({ status }: { status: WorkbenchRow["status"] }) {
  const map = {
    pending: "bg-slate-100 text-slate-600",
    accepted: "bg-emerald-100 text-emerald-800",
    rejected: "bg-red-100 text-red-700",
  } as const;
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${map[status]}`}>{status}</span>;
}

function NewValue({ v }: { v: unknown }) {
  const text = typeof v === "string" ? v : v == null ? "" : String(v);
  const placeholder = /^\[.*\]$/.test(text.trim());
  return placeholder ? <span className="rounded bg-amber-100 px-1 font-mono text-xs text-amber-900">{text}</span> : <>{text}</>;
}

function Field({ value, onChange, placeholder, area }: { value: string; onChange: (v: string) => void; placeholder?: string; area?: boolean }) {
  const cls = "w-full rounded border border-teal-300 bg-white px-2 py-1 text-xs font-normal text-slate-900 no-underline outline-none focus:ring-2 focus:ring-teal-100";
  return area ? (
    <textarea rows={3} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={cls} />
  ) : (
    <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={cls} />
  );
}

function IconBtn({ children, title, onClick, className = "" }: { children: React.ReactNode; title: string; onClick: () => void; className?: string }) {
  return (
    <button title={title} aria-label={title} onClick={onClick} className={`grid h-7 w-7 place-items-center rounded-md transition ${className}`}>
      {children}
    </button>
  );
}

function ExportBtn({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
      {children}
    </button>
  );
}
