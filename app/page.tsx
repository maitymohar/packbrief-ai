"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, X } from "lucide-react";
import Header from "@/components/Header";
import StepInput from "@/components/StepInput";
import StepAudit from "@/components/StepAudit";
import Workbench from "@/components/Workbench";
import { DEMO_EMAIL } from "@/lib/demo/email";
import { SAMPLES } from "@/lib/demo/samples";
import { normBox, urlToDataUrl } from "@/lib/image";
import { pinAudit, pinLocked, pinRows, type Word } from "@/lib/locate";
import type { AuditResult, BriefResult, ClarificationAnswers, WorkbenchRow } from "@/lib/types";

const EMPTY_ANSWERS: ClarificationAnswers = { conflicts: {}, missing: {} };
const DEMO_IMAGE = "/demo/dancing-fish-artwork.png";

/** Replace the "Other" radio sentinel with the typed text before sending to the API. */
function resolveAnswers(a: ClarificationAnswers): ClarificationAnswers {
  const conflicts: ClarificationAnswers["conflicts"] = {};
  for (const [id, v] of Object.entries(a.conflicts)) {
    conflicts[id] = v.choice === "__custom__" ? { choice: v.custom?.trim() || "", custom: v.custom } : { choice: v.choice };
  }
  return { ...a, conflicts };
}

async function postJSON<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({ error: `Request failed (${res.status})` }));
  if (!res.ok || json.error) throw new Error(json.error || `Request failed (${res.status})`);
  return json as T;
}

export default function Home() {
  const [step, setStep] = useState(1);
  const [maxStep, setMaxStep] = useState(1);
  const [image, setImage] = useState<string | null>(null);
  const [imageName, setImageName] = useState("");
  const [email, setEmail] = useState("");
  const [audit, setAudit] = useState<AuditResult | null>(null);
  const [answers, setAnswers] = useState<ClarificationAnswers>(EMPTY_ANSWERS);
  const [brief, setBrief] = useState<BriefResult | null>(null);
  const [rows, setRows] = useState<WorkbenchRow[]>([]);
  const [loading, setLoading] = useState<"audit" | "brief" | "demo" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [providers, setProviders] = useState<{ id: string; model: string }[]>([]);
  const [provider, setProvider] = useState<string>("");
  const [ocr, setOcr] = useState<{ status: "idle" | "running" | "done" | "error"; words: Word[] }>({ status: "idle", words: [] });
  const ocrFor = useRef<string | null>(null);

  // Read the artwork's text as soon as it is uploaded, so findings can be pinned to exact places.
  useEffect(() => {
    ocrFor.current = image;
    if (!image) {
      setOcr({ status: "idle", words: [] });
      return;
    }
    setOcr({ status: "running", words: [] });
    postJSON<{ words: Word[] }>("/api/ocr", { image })
      .then((r) => ocrFor.current === image && setOcr({ status: "done", words: r.words ?? [] }))
      .catch(() => ocrFor.current === image && setOcr({ status: "error", words: [] }));
  }, [image]);

  /** Text the rule checks can read in addition to the AI's own reading of the panels. */
  const ocrText = useMemo(() => ocr.words.map((w) => w.t).join(" "), [ocr.words]);
  const pinnedAudit = useMemo(() => (audit && ocr.words.length ? pinAudit(audit, ocr.words) : audit), [audit, ocr.words]);
  const pinnedRows = useMemo(() => pinRows(rows, ocr.words), [rows, ocr.words]);
  const pinnedBrief = useMemo(() => (brief ? { ...brief, locked_elements: pinLocked(brief.locked_elements, ocr.words) } : brief), [brief, ocr.words]);

  useEffect(() => {
    fetch("/api/provider")
      .then((r) => r.json())
      .then((d) => {
        setProviders(d.available ?? []);
        setProvider(d.default ?? "");
      })
      .catch(() => {});
  }, []);

  const go = (s: number) => {
    setStep(s);
    setMaxStep((m) => Math.max(m, s));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /** Inputs changed: the audit and brief no longer match them, so lock steps 2-3 until the audit is re-run. */
  const invalidateResults = () => {
    setMaxStep(1);
  };

  const loadDemo = async (sampleId?: string) => {
    const sample = SAMPLES.find((s) => s.id === sampleId);
    setLoading("demo");
    setError(null);
    try {
      if (sample) {
        const res = await fetch(sample.email);
        if (!res.ok) throw new Error(`Could not load the sample email (${res.status}).`);
        setEmail(await res.text());
        setImage(await urlToDataUrl(sample.image));
        setImageName(sample.fileName);
      } else {
        setImage(await urlToDataUrl(DEMO_IMAGE));
        setImageName("dancing-fish-honey-almond-500g-artwork.png");
        setEmail(DEMO_EMAIL);
      }
      setAudit(null);
      setBrief(null);
      setRows([]);
      setAnswers(EMPTY_ANSWERS);
      setStep(1);
      setMaxStep(1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(null);
    }
  };

  const runAudit = async () => {
    setLoading("audit");
    setError(null);
    try {
      const res = await postJSON<AuditResult>("/api/audit", { image, email, provider, ocrText });
      setAudit({
        ...res,
        conflicts: (res.conflicts ?? []).map((c) => ({ ...c, box_2d: normBox(c.box_2d), options: c.options ?? [], sources: c.sources ?? [] })),
        hidden_impacts: (res.hidden_impacts ?? []).map((h) => ({ ...h, box_2d: normBox(h.box_2d), affected_elements: h.affected_elements ?? [] })),
        missing_info: (res.missing_info ?? []).map((m) => ({ ...m, fields: m.fields ?? [] })),
        panels_read: res.panels_read ?? [],
      });
      setAnswers(EMPTY_ANSWERS);
      setBrief(null);
      setRows([]);
      setMaxStep(2);
      go(2);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(null);
    }
  };

  const generateBrief = async () => {
    setLoading("brief");
    setError(null);
    try {
      const res = await postJSON<BriefResult>("/api/brief", { image, email, answers: resolveAnswers(answers), audit, provider, ocrText });
      const clean: BriefResult = {
        ...res,
        rows: (res.rows ?? []).map((r) => ({ ...r, box_2d: normBox(r.box_2d), tag: r.tag === "Inferred" ? "Inferred" : "Explicit" })),
        locked_elements: (res.locked_elements ?? []).map((l) => ({ ...l, box_2d: normBox(l.box_2d) })),
        agency_notes: res.agency_notes ?? [],
      };
      setBrief(clean);
      setRows(clean.rows.map((r) => ({ ...r, status: "pending" })));
      setMaxStep(3);
      go(3);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="min-h-screen">
      <Header step={step} maxStep={maxStep} onStep={go} onLoadDemo={loadDemo} demoLoading={loading === "demo"} samplesNeedAI={providers.length === 0} />
      <main className="px-4 py-6 md:px-6">
        {error && (
          <div className="mx-auto mb-4 flex max-w-4xl items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="flex-1 break-words">{error}</div>
            <button onClick={() => setError(null)} aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {step === 1 && (
          <StepInput
            image={image}
            imageName={imageName}
            email={email}
            onImage={(d, n) => {
              setImage(d);
              setImageName(n);
              invalidateResults();
            }}
            onEmail={(v) => {
              setEmail(v);
              invalidateResults();
            }}
            onRun={runAudit}
            providers={providers}
            provider={provider}
            onProvider={setProvider}
            loading={loading === "audit"}
            ocrStatus={ocr.status}
            ocrWords={ocr.words.length}
          />
        )}
        {step === 2 && pinnedAudit && (
          <StepAudit
            audit={pinnedAudit}
            image={image}
            answers={answers}
            setAnswers={setAnswers}
            onBack={() => go(1)}
            onGenerate={generateBrief}
            loading={loading === "brief"}
          />
        )}
        {step === 3 && pinnedBrief && <Workbench brief={pinnedBrief} rows={pinnedRows} setRows={setRows} image={image} />}
      </main>
    </div>
  );
}
