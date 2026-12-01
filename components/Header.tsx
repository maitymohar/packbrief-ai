"use client";
import { Check, Fish, Package, Sparkles } from "lucide-react";

const STEPS = ["Upload & Email", "Audit & Clarify", "Review & Export Brief"];

export default function Header({
  step,
  maxStep,
  onStep,
  onLoadDemo,
  demoLoading,
}: {
  step: number;
  maxStep: number;
  onStep: (s: number) => void;
  onLoadDemo: () => void;
  demoLoading: boolean;
}) {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-4 px-6 py-3">
        <div className="flex items-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-teal-700 text-white">
            <Package className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold leading-tight tracking-tight">
              PackBrief <span className="text-teal-700">AI</span>
            </h1>
            <p className="text-xs text-slate-500">Change-request email → audited artwork revision brief</p>
          </div>
        </div>

        <nav className="order-3 flex w-full items-center justify-center gap-1 md:order-none md:w-auto md:flex-1">
          {STEPS.map((label, i) => {
            const n = i + 1;
            const active = n === step;
            const done = n < step;
            const reachable = n <= maxStep;
            return (
              <div key={label} className="flex items-center">
                <button
                  disabled={!reachable}
                  onClick={() => onStep(n)}
                  className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium transition ${
                    active
                      ? "bg-teal-700 text-white shadow"
                      : done
                        ? "bg-teal-50 text-teal-800 hover:bg-teal-100"
                        : reachable
                          ? "text-slate-600 hover:bg-slate-100"
                          : "cursor-not-allowed text-slate-400"
                  }`}
                >
                  <span
                    className={`grid h-5 w-5 place-items-center rounded-full text-xs ${
                      active ? "bg-white text-teal-700" : done ? "bg-teal-600 text-white" : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {done ? <Check className="h-3 w-3" /> : n}
                  </span>
                  <span className="hidden sm:inline">{label}</span>
                </button>
                {i < STEPS.length - 1 && <span className="mx-1 text-slate-300">→</span>}
              </div>
            );
          })}
        </nav>

        <button
          onClick={onLoadDemo}
          disabled={demoLoading}
          className="ml-auto flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
        >
          {demoLoading ? <Sparkles className="h-4 w-4 animate-spin" /> : <Fish className="h-4 w-4" />}
          Load Demo Data (Dancing Fish Granola)
        </button>
      </div>
    </header>
  );
}
