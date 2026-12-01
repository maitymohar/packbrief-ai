/**
 * Minimal Gemini REST client (no SDK dependency).
 * Uses generateContent with responseMimeType "application/json".
 */
export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.1-pro-preview";

export function hasGeminiKey() {
  return Boolean(process.env.GEMINI_API_KEY);
}

export interface ImageInput {
  /** data URL ("data:image/png;base64,...") or raw base64 */
  data: string;
  mimeType?: string;
}

function splitDataUrl(img: ImageInput) {
  const m = img.data.match(/^data:([^;]+);base64,(.*)$/);
  if (m) return { mimeType: m[1], data: m[2] };
  return { mimeType: img.mimeType || "image/png", data: img.data };
}

export async function callGeminiJSON<T>(opts: {
  system: string;
  prompt: string;
  image?: ImageInput | null;
  temperature?: number;
}): Promise<T> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set");

  const parts: unknown[] = [];
  if (opts.image?.data) {
    const { mimeType, data } = splitDataUrl(opts.image);
    parts.push({ inline_data: { mime_type: mimeType, data } });
  }
  parts.push({ text: opts.prompt });

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: opts.system }] },
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseMimeType: "application/json",
          // Gemini 3 models are tuned for the default temperature (1.0); Google advises not lowering it.
          ...(GEMINI_MODEL.startsWith("gemini-3") ? {} : { temperature: opts.temperature ?? 0.1 }),
        },
      }),
    }
  );

  if (!res.ok) {
    const body = await res.text();
    throw new Error(geminiErrorMessage(res.status, body));
  }

  const json = await res.json();
  const text: string =
    json?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
  if (!text) throw new Error("Gemini returned an empty response");
  return parseJSONLoose<T>(text);
}

/** Turn a Gemini HTTP error into something a user can act on. */
export function geminiErrorMessage(status: number, body: string): string {
  if (status === 429) {
    if (/free_tier/i.test(body) && /limit:\s*0\b/.test(body)) {
      return `Gemini quota error: the model "${GEMINI_MODEL}" has no free-tier quota on this API key. Enable billing for the key in Google AI Studio, set GEMINI_MODEL to a model with free-tier access (e.g. gemini-2.5-flash), or add ANTHROPIC_API_KEY to use Claude.`;
    }
    return `Gemini rate limit reached for "${GEMINI_MODEL}". Wait a minute and try again, or check your quota at https://ai.dev/rate-limit.`;
  }
  if (status === 401 || status === 403) return `Gemini rejected the API key (${status}). Check GEMINI_API_KEY in your .env file.`;
  if (status === 404) return `Gemini model "${GEMINI_MODEL}" was not found (404). Check GEMINI_MODEL in your .env file.`;
  return `Gemini API error ${status}: ${body.slice(0, 500)}`;
}

export function parseJSONLoose<T>(text: string): T {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        /* fall through to the readable error */
      }
    }
    throw new Error("Could not parse JSON from the AI model's response. Please try again.");
  }
}
