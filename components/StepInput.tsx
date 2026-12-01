"use client";
import { useCallback, useRef, useState } from "react";
import { Cpu, ImageUp, Loader2, Mail, ScanText, ShieldCheck, Trash2 } from "lucide-react";
import { fileToDataUrl } from "@/lib/image";
import { providerLabel } from "@/lib/provider-labels";
import LoadingText from "./LoadingText";

const ACCEPT = ["image/png", "image/jpeg", "image/webp"];

export default function StepInput({
  image,
  imageName,
  email,
  onImage,
  onEmail,
  onRun,
  loading,
  providers,
  provider,
  onProvider,
  ocrStatus = "idle",
  ocrWords = 0,
}: {
  image: string | null;
  imageName: string;
  email: string;
  onImage: (dataUrl: string | null, name: string) => void;
  onEmail: (v: string) => void;
  onRun: () => void;
  loading: boolean;
  providers: { id: string; model: string }[];
  provider: string;
  onProvider: (p: string) => void;
  ocrStatus?: "idle" | "running" | "done" | "error";
  ocrWords?: number;
}) {
  const [drag, setDrag] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = useCallback(
    async (files: FileList | null) => {
      const f = files?.[0];
      if (!f) return;
      if (!ACCEPT.includes(f.type)) {
        setErr("Please upload a PNG, JPG or WEBP image.");
        return;
      }
      setErr(null);
      setReading(true);
      try {
        onImage(await fileToDataUrl(f), f.name);
      } catch (e) {
        setErr(e instanceof Error ? e.message : "Could not read this image.");
      } finally {
        setReading(false);
      }
    },
    [onImage]
  );

  const canRun = !!email.trim() && !loading && !reading;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="arrive rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" style={{ ["--d" as string]: "0.1s" }}>
          <h2 className="mb-1 flex items-center gap-2 font-semibold">
            <ImageUp className="h-5 w-5 text-teal-700" /> Packaging artwork
          </h2>
          <p className="mb-4 text-sm text-slate-500">Upload the flat artwork showing all panels (front, back and sides).</p>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              handleFiles(e.dataTransfer.files);
            }}
            onClick={() => inputRef.current?.click()}
            className={`relative flex min-h-[320px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed transition ${
              drag ? "border-teal-500 bg-teal-50" : "border-slate-300 bg-slate-50 hover:border-teal-400"
            }`}
          >
            {image ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image} alt="Artwork preview" className="max-h-[420px] w-full rounded-lg object-contain p-2" />
                <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between rounded-lg bg-white/90 px-3 py-1.5 text-xs shadow">
                  <span className="truncate font-medium text-slate-700">{imageName}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onImage(null, "");
                    }}
                    className="flex items-center gap-1 text-red-600 hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                </div>
              </>
            ) : (
              <div className="text-center">
                <ImageUp className="mx-auto mb-3 h-10 w-10 text-slate-400" />
                <p className="font-medium text-slate-700">Drag & drop artwork here</p>
                <p className="text-sm text-slate-500">or click to browse · PNG, JPG, WEBP</p>
              </div>
            )}
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPT.join(",")}
              className="hidden"
              onChange={(e) => {
                void handleFiles(e.target.files);
                e.target.value = ""; // allow picking the same file again after "Remove"
              }}
            />
          </div>
          {reading && <p className="mt-2 text-sm text-slate-500">Preparing image…</p>}
          {image && !reading && ocrStatus !== "idle" && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
              <ScanText className="h-3.5 w-3.5" />
              {ocrStatus === "running" && "Reading the text on the artwork…"}
              {ocrStatus === "done" && `Text recognition: ${ocrWords} words found. Findings will be pinned to their exact place.`}
              {ocrStatus === "error" && "Text recognition unavailable: locations will come from the AI only."}
            </p>
          )}
          {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
        </section>

        <section className="arrive flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" style={{ ["--d" as string]: "0.2s" }}>
          <h2 className="mb-1 flex items-center gap-2 font-semibold">
            <Mail className="h-5 w-5 text-teal-700" /> Product team email
          </h2>
          <p className="mb-4 text-sm text-slate-500">Paste the change request exactly as you received it, P.S. lines included.</p>
          <textarea
            value={email}
            onChange={(e) => onEmail(e.target.value)}
            placeholder="Hi team, please brief the agency on the following changes…"
            className="min-h-[320px] flex-1 resize-y rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-sm leading-relaxed outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
          />
        </section>
      </div>

      <div className="arrive mt-6 flex flex-col items-center gap-2" style={{ ["--d" as string]: "0.3s" }}>
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <Cpu className="h-4 w-4 text-teal-700" />
          AI model:
          {providers.length > 0 ? (
            <select
              value={provider}
              onChange={(e) => onProvider(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm outline-none focus:border-teal-500"
            >
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {providerLabel(p.id)} ({p.model})
                </option>
              ))}
            </select>
          ) : (
            <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs">Demo mode (no API key set, sample results)</span>
          )}
        </div>
        <button
          onClick={onRun}
          disabled={!canRun}
          className="flex items-center gap-2 rounded-xl bg-teal-700 px-6 py-3 text-base font-semibold text-white shadow-lg shadow-teal-700/20 hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ShieldCheck className="h-5 w-5" />}
          {loading ? (
            <LoadingText steps={["Reading every panel…", "Copying the small print…", "Comparing the email with the pack…", "Looking for conflicts…", "Working out downstream impacts…", "Running compliance rule checks…", "Almost there…"]} every={provider === "ollama" ? 10000 : 5000} />
          ) : (
            "Run Artwork Compliance Audit"
          )}
        </button>
        {!image && <p className="text-xs text-slate-500">Tip: an artwork image is required for a live audit. Use the demo button to try it instantly.</p>}
      </div>
    </div>
  );
}
