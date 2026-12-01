/** Provider routing: Claude (Anthropic), Gemini or OpenAI, chosen per request or via AI_PROVIDER. */
import { callClaudeJSON, hasClaudeKey, CLAUDE_MODEL } from "./claude";
import { callGeminiJSON, hasGeminiKey, GEMINI_MODEL, type ImageInput } from "./gemini";
import { callOpenAIJSON, hasOpenAIKey, OPENAI_MODEL } from "./openai";

export type Provider = "claude" | "gemini" | "openai";

const PROVIDERS: Provider[] = ["claude", "gemini", "openai"];

export function availableProviders(): Provider[] {
  const p: Provider[] = [];
  if (hasClaudeKey()) p.push("claude");
  if (hasGeminiKey()) p.push("gemini");
  if (hasOpenAIKey()) p.push("openai");
  return p;
}

/** Requested provider if its key is set; else AI_PROVIDER; else Claude, then Gemini, then OpenAI. Null = mock mode. */
export function resolveProvider(requested?: string | null): Provider | null {
  const avail = availableProviders();
  for (const want of [requested, process.env.AI_PROVIDER]) {
    const w = (want || "").toLowerCase() as Provider;
    if (PROVIDERS.includes(w) && avail.includes(w)) return w;
  }
  return avail[0] ?? null;
}

export function modelFor(p: Provider) {
  return p === "claude" ? CLAUDE_MODEL : p === "gemini" ? GEMINI_MODEL : OPENAI_MODEL;
}

export function callAIJSON<T>(provider: Provider, opts: { system: string; prompt: string; image?: ImageInput | null }) {
  if (provider === "claude") return callClaudeJSON<T>(opts);
  if (provider === "gemini") return callGeminiJSON<T>(opts);
  return callOpenAIJSON<T>(opts);
}
