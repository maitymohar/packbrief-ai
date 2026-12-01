"use client";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Fish, FlaskConical, Package, Sparkles } from "lucide-react";
import { SAMPLES } from "@/lib/demo/samples";

const STEPS = ["Upload & Email", "Audit & Clarify", "Review & Export Brief"];

export default function Header({
  step,
  maxStep,
  onStep,
  onLoadDemo,
  demoLoading,
  samplesNeedAI = false,
}: {
  step: number;
  maxStep: number;
  onStep: (s: number) => void;
  onLoadDemo: (sampleId?: string) => void;
  demoLoading: boolean;
  /** No AI model configured: the extra samples need one (demo mode only has Dancing Fish answers). */
  samplesNeedAI?: boolean;
}) {
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);
  return (
    <header className="arrive-down no-print sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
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

        <div className="ml-auto flex items-center gap-2">
        <button
          onClick={() => onLoadDemo()}
          disabled={demoLoading}
          className="ml-auto flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
        >
          {demoLoading ? <Sparkles className="h-4 w-4 animate-spin" /> : <Fish className="h-4 w-4" />}
          Load Demo Data (Dancing Fish Granola)
        </button>
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setMenu((v) => !v)}
            disabled={demoLoading}
            aria-haspopup="menu"
            aria-expanded={menu}
            className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <FlaskConical className="h-4 w-4" /> More samples <ChevronDown className="h-3.5 w-3.5" />
          </button>
          {menu && (
            <div role="menu" className="absolute right-0 z-40 mt-1 w-80 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
              {SAMPLES.map((s) => (
                <button
                  key={s.id}
                  role="menuitem"
                  disabled={samplesNeedAI}
                  onClick={() => {
                    setMenu(false);
                    onLoadDemo(s.id);
                  }}
                  className="block w-full rounded-lg px-3 py-2 text-left hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <div className="text-sm font-medium text-slate-800">{s.name}</div>
                  <div className="text-xs text-slate-500">Tests: {s.tests}</div>
                </button>
              ))}
              {samplesNeedAI && <p className="px-3 py-2 text-xs text-amber-700">These need an AI model (demo mode only has answers for Dancing Fish). Set OLLAMA_MODEL or an API key in .env.</p>}
            </div>
          )}
        </div>
        </div>
      </div>
    </header>
  );
}
