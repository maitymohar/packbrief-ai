"use client";
import { useState } from "react";
import { Eye, EyeOff, ImageOff } from "lucide-react";
import type { Box2D } from "@/lib/types";
import { normBox } from "@/lib/image";

export interface Region {
  id: string;
  label: string;
  box: Box2D | null;
  kind: "explicit" | "inferred" | "locked" | "manual" | "conflict" | "impact";
}

const COLORS: Record<Region["kind"], { stroke: string; fill: string; chip: string }> = {
  explicit: { stroke: "#4f46e5", fill: "rgba(79,70,229,0.15)", chip: "bg-indigo-600" },
  inferred: { stroke: "#7c3aed", fill: "rgba(124,58,237,0.15)", chip: "bg-violet-600" },
  manual: { stroke: "#0891b2", fill: "rgba(8,145,178,0.15)", chip: "bg-cyan-600" },
  locked: { stroke: "#dc2626", fill: "rgba(220,38,38,0.12)", chip: "bg-red-600" },
  conflict: { stroke: "#d97706", fill: "rgba(217,119,6,0.15)", chip: "bg-amber-600" },
  impact: { stroke: "#2563eb", fill: "rgba(37,99,235,0.15)", chip: "bg-blue-600" },
};

export default function ArtworkViewer({
  image,
  regions,
  activeId,
  title = "Artwork viewer",
  hint = "Hover a row to locate it on the pack",
}: {
  image: string | null;
  regions: Region[];
  activeId: string | null;
  title?: string;
  hint?: string;
}) {
  const [showAll, setShowAll] = useState(false);
  const active = regions.find((r) => r.id === activeId);
  const activeBox = normBox(active?.box);
  const visible = showAll ? regions.filter((r) => normBox(r.box)) : [];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="mb-2 flex items-center justify-between px-1">
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="text-xs text-slate-500">{hint}</p>
        </div>
        <button
          onClick={() => setShowAll((v) => !v)}
          className="flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
        >
          {showAll ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {showAll ? "Hide regions" : "Show all regions"}
        </button>
      </div>

      {image ? (
        <div className="relative w-full overflow-hidden rounded-lg border border-slate-100 bg-slate-50">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt="Packaging artwork" className="block h-auto w-full select-none" draggable={false} />
          <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1000 1000" preserveAspectRatio="none">
            {visible.map((r) => {
              const b = normBox(r.box)!;
              const c = COLORS[r.kind];
              return (
                <rect
                  key={r.id}
                  x={b[1]}
                  y={b[0]}
                  width={b[3] - b[1]}
                  height={b[2] - b[0]}
                  fill="none"
                  stroke={c.stroke}
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                  vectorEffect="non-scaling-stroke"
                  opacity={0.7}
                />
              );
            })}
            {activeBox && active && (
              <>
                <defs>
                  <mask id="spot">
                    <rect width="1000" height="1000" fill="white" />
                    <rect x={activeBox[1]} y={activeBox[0]} width={activeBox[3] - activeBox[1]} height={activeBox[2] - activeBox[0]} fill="black" />
                  </mask>
                </defs>
                <rect width="1000" height="1000" fill="rgba(15,23,42,0.35)" mask="url(#spot)" />
                <rect
                  x={activeBox[1]}
                  y={activeBox[0]}
                  width={activeBox[3] - activeBox[1]}
                  height={activeBox[2] - activeBox[0]}
                  fill={COLORS[active.kind].fill}
                  stroke={COLORS[active.kind].stroke}
                  strokeWidth={3}
                  vectorEffect="non-scaling-stroke"
                  className="animate-pulse"
                />
              </>
            )}
          </svg>
          {activeBox && active && (
            <div
              className={`pointer-events-none absolute z-10 max-w-[70%] rounded-md px-2 py-1 text-xs font-semibold text-white shadow-lg ${
                activeBox[0] < 80 ? "mt-1" : "-mt-1 -translate-y-full"
              } ${COLORS[active.kind].chip}`}
              style={{
                left: `${Math.min(activeBox[1] / 10, 70)}%`,
                top: `${(activeBox[0] < 80 ? activeBox[2] : activeBox[0]) / 10}%`,
              }}
            >
              {active.label}
            </div>
          )}
        </div>
      ) : (
        <div className="grid h-64 place-items-center rounded-lg bg-slate-50 text-sm text-slate-400">
          <div className="text-center">
            <ImageOff className="mx-auto mb-2 h-8 w-8" />
            No artwork uploaded
          </div>
        </div>
      )}
      {active && !activeBox && <p className="mt-2 px-1 text-xs text-slate-500">No location box for “{active.label}”.</p>}
      <div className="mt-2 flex flex-wrap gap-3 px-1 text-[11px] text-slate-500">
        {(["explicit", "inferred", "locked"] as const).map((k) => (
          <span key={k} className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLORS[k].stroke }} />
            {k === "locked" ? "Do not change" : k[0].toUpperCase() + k.slice(1)}
          </span>
        ))}
      </div>
    </div>
  );
}
