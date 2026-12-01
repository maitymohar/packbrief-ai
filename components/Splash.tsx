import { Package } from "lucide-react";

/**
 * Arrival animation: a dieline outline appears panel by panel while a scan line reads it,
 * then the brand, then the whole overlay fades away and the page rises in (see globals.css).
 * Pure CSS: rendered on the server, never blocks clicks, plays once per browser session
 * (layout.tsx sets html[data-arrived] on later loads) and is skipped for reduced motion.
 */
const PANELS = [
  { w: 34, label: "SIDE" },
  { w: 70, label: "FRONT" },
  { w: 34, label: "SIDE" },
  { w: 78, label: "BACK" },
];

export default function Splash() {
  return (
    <div className="splash" aria-hidden="true">
      <div className="flex flex-col items-center gap-6">
        <div className="splash-dieline">
          {PANELS.map((p, i) => (
            <div key={i} className="splash-panel" style={{ width: p.w, ["--i" as string]: i }}>
              <span>{p.label}</span>
              <i />
              <i />
              <i />
            </div>
          ))}
          <div className="splash-scan" />
        </div>
        <div className="splash-brand flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-xl bg-teal-700 text-white shadow-lg shadow-teal-900/20">
            <Package className="h-7 w-7" />
          </div>
          <div className="text-3xl font-bold tracking-tight text-slate-900">
            PackBrief <span className="text-teal-700">AI</span>
          </div>
        </div>
        <p className="splash-tag text-sm font-medium text-slate-500">Reading every panel, so nothing gets missed</p>
      </div>
    </div>
  );
}
