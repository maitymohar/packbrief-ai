/** Provider routing: Claude (Anthropic), Gemini, OpenAI, OpenRouter or a local Ollama model, chosen per request or via AI_PROVIDER. */
import { callClaudeJSON, hasClaudeKey, CLAUDE_MODEL } from "./claude";
import { callGeminiJSON, hasGeminiKey, GEMINI_MODEL, type ImageInput } from "./gemini";
import { callOpenAIJSON, hasOpenAIKey, OPENAI_MODEL } from "./openai";
import { callOllamaJSON, hasOllama, OLLAMA_MODEL } from "./ollama";
import { callOpenRouterJSON, hasOpenRouterKey, OPENROUTER_MODEL } from "./openrouter";

export type Provider = "claude" | "gemini" | "openai" | "openrouter" | "ollama";

const PROVIDERS: Provider[] = ["claude", "gemini", "openai", "openrouter", "ollama"];

export function availableProviders(): Provider[] {
  const p: Provider[] = [];
  if (hasClaudeKey()) p.push("claude");
  if (hasGeminiKey()) p.push("gemini");
  if (hasOpenAIKey()) p.push("openai");
  if (hasOpenRouterKey()) p.push("openrouter");
  if (hasOllama()) p.push("ollama");
  return p;
}

/** Requested provider if its key is set; else AI_PROVIDER; else Claude, Gemini, OpenAI, OpenRouter, then the local model. Null = mock mode. */
export function resolveProvider(requested?: string | null): Provider | null {
  const avail = availableProviders();
  for (const want of [requested, process.env.AI_PROVIDER]) {
    const w = (want || "").toLowerCase() as Provider;
    if (PROVIDERS.includes(w) && avail.includes(w)) return w;
  }
  return avail[0] ?? null;
}

export function modelFor(p: Provider) {
  if (p === "claude") return CLAUDE_MODEL;
  if (p === "gemini") return GEMINI_MODEL;
  if (p === "openai") return OPENAI_MODEL;
  if (p === "openrouter") return OPENROUTER_MODEL;
  return OLLAMA_MODEL;
}

export function callAIJSON<T>(provider: Provider, opts: { system: string; prompt: string; image?: ImageInput | null; signal?: AbortSignal }) {
  if (provider === "claude") return callClaudeJSON<T>(opts);
  if (provider === "gemini") return callGeminiJSON<T>(opts);
  if (provider === "openai") return callOpenAIJSON<T>(opts);
  if (provider === "openrouter") return callOpenRouterJSON<T>(opts);
  return callOllamaJSON<T>(opts);
}
