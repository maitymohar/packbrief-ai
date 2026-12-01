import { NextResponse } from "next/server";
import { callAIJSON, modelFor, resolveProvider } from "@/lib/ai";
import { BRIEF_SYSTEM, briefPrompt } from "@/lib/prompts";
import { buildMockBrief } from "@/lib/demo/mock";
import { normalizeBrief, readJSONBody } from "@/lib/normalize";
import type { BriefResult, ClarificationAnswers } from "@/lib/types";

export const runtime = "nodejs";
// High-effort reasoning over a full dieline can take several minutes.
export const maxDuration = 300;

export async function POST(req: Request) {
  const body = await readJSONBody<{
    image?: string;
    email?: string;
    answers?: ClarificationAnswers;
    audit?: unknown;
    forceMock?: boolean;
    provider?: string;
  }>(req);
  if (!body) return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  const { image, email, answers, audit, forceMock, provider: requested } = body;
  if (typeof email !== "string" || !email.trim()) return NextResponse.json({ error: "Email text is required." }, { status: 400 });
  const safeAnswers: ClarificationAnswers = {
    conflicts: answers?.conflicts ?? {},
    missing: answers?.missing ?? {},
    ...(answers?.notes ? { notes: answers.notes } : {}),
  };

  try {
    // PACKBRIEF_FORCE_MOCK=1 forces demo responses (used by the end-to-end tests)
    const provider = process.env.PACKBRIEF_FORCE_MOCK === "1" ? null : resolveProvider(requested);
    if (forceMock || !provider) {
      await new Promise((r) => setTimeout(r, Number(process.env.PACKBRIEF_MOCK_DELAY_MS ?? 1200)));
      return NextResponse.json({
        ...buildMockBrief(safeAnswers),
        mode: "mock",
        warning: forceMock
          ? "Demo mode: sample brief for the Dancing Fish demo."
          : "Sample brief for the Dancing Fish demo (no ANTHROPIC_API_KEY, GEMINI_API_KEY or OPENAI_API_KEY set).",
      } satisfies BriefResult);
    }

    if (typeof image !== "string" || !image) return NextResponse.json({ error: "An artwork image is required." }, { status: 400 });

    const result = await callAIJSON<unknown>(provider, {
      system: BRIEF_SYSTEM,
      prompt: briefPrompt(email, safeAnswers, audit),
      image: { data: image },
    });
    return NextResponse.json({
      ...normalizeBrief(result),
      mode: "live",
      provider,
      model: modelFor(provider),
    } satisfies BriefResult);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
