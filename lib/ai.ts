/** Provider routing: Claude (Anthropic) or Gemini, chosen per request or via AI_PROVIDER. */
import { callClaudeJSON, hasClaudeKey, CLAUDE_MODEL } from "./claude";
import { callGeminiJSON, hasGeminiKey, GEMINI_MODEL, type ImageInput } from "./gemini";

export type Provider = "claude" | "gemini";

export function availableProviders(): Provider[] {
  const p: Provider[] = [];
  if (hasClaudeKey()) p.push("claude");
  if (hasGeminiKey()) p.push("gemini");
  return p;
}

/** Requested provider if its key is set; else AI_PROVIDER; else Claude, then Gemini. Null = mock mode. */
export function resolveProvider(requested?: string | null): Provider | null {
  const avail = availableProviders();
  const want = (requested || process.env.AI_PROVIDER || "").toLowerCase();
  if (want === "claude" || want === "gemini") {
    if (avail.includes(want)) return want;
  }
  return avail[0] ?? null;
}

export function modelFor(p: Provider) {
  return p === "claude" ? CLAUDE_MODEL : GEMINI_MODEL;
}

export function callAIJSON<T>(provider: Provider, opts: { system: string; prompt: string; image?: ImageInput | null }) {
  return provider === "claude" ? callClaudeJSON<T>(opts) : callGeminiJSON<T>(opts);
}
