/**
 * Claude (Anthropic) client for PackBrief AI.
 * Uses the official @anthropic-ai/sdk with image input, streaming, adaptive thinking
 * and server-side refusal fallbacks. Returns parsed JSON.
 */
import Anthropic from "@anthropic-ai/sdk";
import { parseJSONLoose, type ImageInput } from "./gemini";

export const CLAUDE_MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";

export function hasClaudeKey() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

type ImageMediaType = "image/png" | "image/jpeg" | "image/webp" | "image/gif";

function splitDataUrl(img: ImageInput): { media_type: ImageMediaType; data: string } {
  const m = img.data.match(/^data:([^;]+);base64,(.*)$/);
  const media = (m ? m[1] : img.mimeType || "image/png") as ImageMediaType;
  return { media_type: media, data: m ? m[2] : img.data };
}

export async function callClaudeJSON<T>(opts: { system: string; prompt: string; image?: ImageInput | null }): Promise<T> {
  const client = new Anthropic(); // reads ANTHROPIC_API_KEY

  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (opts.image?.data) {
    const { media_type, data } = splitDataUrl(opts.image);
    content.push({ type: "image", source: { type: "base64", media_type, data } });
  }
  content.push({
    type: "text",
    text: `${opts.prompt}\n\nRespond with a single JSON object only (no markdown fences, no prose before or after).`,
  });

  const stream = client.beta.messages.stream({
    model: CLAUDE_MODEL,
    max_tokens: 64000,
    system: opts.system,
    thinking: { type: "adaptive" },
    output_config: { effort: "high" },
    // If a safety classifier declines, the API retries on a fallback model in the same call.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    messages: [{ role: "user", content }],
  });
  const message = await stream.finalMessage();

  if (message.stop_reason === "refusal") throw new Error("Claude declined this request (refusal).");
  if (message.stop_reason === "max_tokens") throw new Error("Claude response was cut off (max_tokens). Try a smaller artwork or shorter email.");

  const text = message.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  if (!text) throw new Error("Claude returned an empty response");
  return parseJSONLoose<T>(text);
}
