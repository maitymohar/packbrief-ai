/**
 * OpenRouter client (https://openrouter.ai): one key gives access to many hosted models,
 * including free vision models (ids ending in ":free"), so a deployed copy can show real AI
 * results without paid credits. Uses OpenRouter's OpenAI-compatible Chat Completions API.
 * Free models have daily request limits and can be busy; the error messages say so.
 */
import { parseJSONLoose, type ImageInput } from "./gemini";

export const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL || "google/gemma-4-31b-it:free";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

export function hasOpenRouterKey() {
  return Boolean(process.env.OPENROUTER_API_KEY);
}

function toDataUrl(img: ImageInput) {
  return img.data.startsWith("data:") ? img.data : `data:${img.mimeType || "image/png"};base64,${img.data}`;
}

/** Turn an OpenRouter HTTP error into something a user can act on. */
export function openRouterErrorMessage(status: number, body: string): string {
  let message = "";
  try {
    message = JSON.parse(body)?.error?.message ?? "";
  } catch {
    /* not JSON */
  }
  const free = OPENROUTER_MODEL.endsWith(":free");
  if (status === 429) {
    return free
      ? `The free model "${OPENROUTER_MODEL}" is busy or this key has used its free requests for today. Wait a minute and try again, or set OPENROUTER_MODEL to another ":free" model.`
      : `OpenRouter rate limit reached for "${OPENROUTER_MODEL}". Wait a minute and try again.`;
  }
  if (status === 402) {
    return free
      ? `OpenRouter refused the free model "${OPENROUTER_MODEL}" (402). Check that the model id still ends in ":free" at openrouter.ai/models.`
      : `OpenRouter has no credit left for "${OPENROUTER_MODEL}". Use a ":free" model or add credit at openrouter.ai.`;
  }
  if (status === 401) return "OpenRouter rejected the API key (401). Check OPENROUTER_API_KEY.";
  if (status === 404) return `OpenRouter model "${OPENROUTER_MODEL}" was not found or can't read images. Check OPENROUTER_MODEL at openrouter.ai/models.`;
  return `OpenRouter error ${status}: ${(message || body).slice(0, 500)}`;
}

export async function callOpenRouterJSON<T>(opts: { system: string; prompt: string; image?: ImageInput | null; signal?: AbortSignal }): Promise<T> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error("OPENROUTER_API_KEY is not set");

  const content: unknown[] = [];
  if (opts.image?.data) content.push({ type: "image_url", image_url: { url: toDataUrl(opts.image) } });
  content.push({ type: "text", text: `${opts.prompt}\n\nRespond with a single JSON object only.` });

  let res: Response;
  try {
    res = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, "X-Title": "PackBrief AI" },
      signal: opts.signal,
      body: JSON.stringify({
        model: OPENROUTER_MODEL,
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content },
        ],
        response_format: { type: "json_object" },
        temperature: 0.1,
        max_tokens: 16000,
      }),
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw new Error("Request cancelled.");
    throw new Error(`Can't reach OpenRouter: ${(e as Error).message}`);
  }

  if (!res.ok) throw new Error(openRouterErrorMessage(res.status, await res.text()));

  const json = await res.json();
  // OpenRouter can answer 200 with an error from the upstream provider.
  if (json?.error) throw new Error(openRouterErrorMessage(Number(json.error.code) || 502, JSON.stringify(json)));
  const choice = json?.choices?.[0];
  if (choice?.finish_reason === "length") throw new Error("The model's reply was cut off (token limit). Try a shorter email or another model.");
  const text: string = choice?.message?.content ?? "";
  if (!text) throw new Error(`OpenRouter model "${OPENROUTER_MODEL}" returned an empty response. Try again or pick another ":free" model.`);
  return parseJSONLoose<T>(text);
}
