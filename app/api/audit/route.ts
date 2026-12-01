import { NextResponse } from "next/server";
import { callAIJSON, modelFor, resolveProvider } from "@/lib/ai";
import { AUDIT_SYSTEM, auditPrompt } from "@/lib/prompts";
import { MOCK_AUDIT } from "@/lib/demo/mock";
import { normalizeAudit, readJSONBody } from "@/lib/normalize";
import { mergeRulesIntoAudit } from "@/lib/rules/merge";
import type { AuditResult } from "@/lib/types";

export const runtime = "nodejs";
// High-effort reasoning over a full dieline can take several minutes.
export const maxDuration = 300;

export async function POST(req: Request) {
  const body = await readJSONBody<{ image?: string; email?: string; forceMock?: boolean; provider?: string }>(req);
  if (!body) return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  const { image, email, forceMock, provider: requested } = body;
  if (typeof email !== "string" || !email.trim()) return NextResponse.json({ error: "Email text is required." }, { status: 400 });

  try {
    // PACKBRIEF_FORCE_MOCK=1 forces demo responses (used by the end-to-end tests)
    const provider = process.env.PACKBRIEF_FORCE_MOCK === "1" ? null : resolveProvider(requested);
    if (forceMock || !provider) {
      await new Promise((r) => setTimeout(r, Number(process.env.PACKBRIEF_MOCK_DELAY_MS ?? 1200))); // feel like a real call in demos
      return NextResponse.json({
        ...mergeRulesIntoAudit(MOCK_AUDIT, email),
        mode: "mock",
        warning: forceMock
          ? "Demo mode: showing sample results for the Dancing Fish demo."
          : "No AI provider is configured (ANTHROPIC_API_KEY, GEMINI_API_KEY, OPENAI_API_KEY or OLLAMA_MODEL), so these are sample results for the Dancing Fish demo. Add one in .env to audit your own artwork.",
      } satisfies AuditResult);
    }

    if (typeof image !== "string" || !image) return NextResponse.json({ error: "An artwork image is required." }, { status: 400 });

    const result = await callAIJSON<unknown>(provider, { system: AUDIT_SYSTEM, prompt: auditPrompt(email), image: { data: image } });
    return NextResponse.json({
      ...mergeRulesIntoAudit(normalizeAudit(result), email),
      mode: "live",
      provider,
      model: modelFor(provider),
    } satisfies AuditResult);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
