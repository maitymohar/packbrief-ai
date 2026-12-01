/**
 * Minimal OpenAI client (no SDK dependency) using the Chat Completions API
 * with image input and JSON-object output. Returns parsed JSON.
 */
import { parseJSONLoose, type ImageInput } from "./gemini";

export const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-5.5";

export function hasOpenAIKey() {
  return Boolean(process.env.OPENAI_API_KEY);
}

/** OpenAI accepts data URLs directly; wrap raw base64 in one if needed. */
function toDataUrl(img: ImageInput) {
  return img.data.startsWith("data:") ? img.data : `data:${img.mimeType || "image/png"};base64,${img.data}`;
}

/** Turn an OpenAI HTTP error into something a user can act on. */
export function openAIErrorMessage(status: number, body: string): string {
  let code = "";
  let type = "";
  let message = "";
  try {
    const j = JSON.parse(body);
    code = j?.error?.code ?? "";
    type = j?.error?.type ?? "";
    message = j?.error?.message ?? "";
  } catch {
    /* not JSON */
  }
  const outOfCredit = ["insufficient_quota", "credit_balance_exhausted"];
  if (status === 429 && (outOfCredit.includes(code) || outOfCredit.includes(type))) {
    return "OpenAI quota error: this API key has no credit left. Add credit under Billing at platform.openai.com, or use another provider.";
  }
  if (status === 429) return `OpenAI rate limit reached for "${OPENAI_MODEL}". Wait a minute and try again.`;
  if (status === 401) return "OpenAI rejected the API key (401). Check OPENAI_API_KEY in your .env file.";
  if (status === 404 || code === "model_not_found") return `OpenAI model "${OPENAI_MODEL}" is not available to this key. Check OPENAI_MODEL in your .env file.`;
  return `OpenAI API error ${status}: ${(message || body).slice(0, 500)}`;
}

export async function callOpenAIJSON<T>(opts: { system: string; prompt: string; image?: ImageInput | null }): Promise<T> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY is not set");

  const content: unknown[] = [];
  if (opts.image?.data) content.push({ type: "image_url", image_url: { url: toDataUrl(opts.image), detail: "high" } });
  content.push({ type: "text", text: `${opts.prompt}\n\nRespond with a single JSON object only.` });

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      messages: [
        { role: "system", content: opts.system },
        { role: "user", content },
      ],
      response_format: { type: "json_object" },
      max_completion_tokens: 32000,
    }),
  });

  if (!res.ok) throw new Error(openAIErrorMessage(res.status, await res.text()));

  const json = await res.json();
  const choice = json?.choices?.[0];
  if (choice?.message?.refusal) throw new Error(`OpenAI declined this request: ${choice.message.refusal}`);
  if (choice?.finish_reason === "length") throw new Error("OpenAI response was cut off (token limit). Try a smaller artwork or shorter email.");
  const text: string = choice?.message?.content ?? "";
  if (!text) throw new Error("OpenAI returned an empty response");
  return parseJSONLoose<T>(text);
}
