/** Display names for AI providers. Client-safe: no SDK or server imports. */
export const PROVIDER_LABELS: Record<string, string> = { claude: "Claude", gemini: "Gemini", openai: "OpenAI", openrouter: "OpenRouter", ollama: "Local (Ollama)" };

export function providerLabel(p?: string | null) {
  return (p && PROVIDER_LABELS[p]) || "AI";
}
