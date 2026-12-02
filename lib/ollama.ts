/**
 * Local model client for Ollama (https://ollama.com): no API key, runs on this machine.
 * Uses Ollama's native /api/chat (not its OpenAI-compatible endpoint) so we can raise the
 * context window: the default is too small for a full artwork image plus our prompts.
 * Streams the reply so long local generations don't hit Node's 5-minute header timeout.
 */
import { parseJSONLoose, type ImageInput } from "./gemini";

/** Opt-in: the provider is offered only when OLLAMA_MODEL is set. */
export const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "";
export const OLLAMA_URL = (process.env.OLLAMA_URL || "http://localhost:11434").replace(/\/+$/, "");
// Optional: sent as a Bearer token, for an Ollama reached through scripts/ollama-tunnel.mjs.
const OLLAMA_API_KEY = process.env.OLLAMA_API_KEY || "";
// 32k fits a 2400px artwork (~7k image tokens on Qwen2.5-VL) plus prompts, audit JSON and the reply.
const NUM_CTX = Number(process.env.OLLAMA_NUM_CTX) || 32768;
// Cap the reply: small models sometimes loop until the context is full, which can take many minutes.
const NUM_PREDICT = Number(process.env.OLLAMA_NUM_PREDICT) || 6144;

export function hasOllama() {
  return Boolean(process.env.OLLAMA_MODEL);
}

/** Ollama wants raw base64, without the data: URL prefix. */
function rawBase64(img: ImageInput) {
  const m = img.data.match(/^data:[^;]+;base64,(.*)$/);
  return m ? m[1] : img.data;
}

/** Tracks brace depth across streamed pieces (ignoring braces inside strings). */
export class JsonEnd {
  private depth = 0;
  private started = false;
  private inString = false;
  private escaped = false;
  /** Index in `piece` where the top-level object closes, or -1. */
  feed(piece: string): number {
    for (let i = 0; i < piece.length; i++) {
      const c = piece[i];
      if (this.inString) {
        if (this.escaped) this.escaped = false;
        else if (c === "\\") this.escaped = true;
        else if (c === '"') this.inString = false;
        continue;
      }
      if (c === '"') this.inString = true;
      else if (c === "{") {
        this.depth++;
        this.started = true;
      } else if (c === "}" && this.started) {
        this.depth--;
        if (this.depth === 0) return i;
      }
    }
    return -1;
  }
}

export function ollamaErrorMessage(status: number, body: string): string {
  if (status === 401) return "The Ollama tunnel rejected the token (401). OLLAMA_API_KEY must match the token printed by scripts/ollama-tunnel.mjs.";
  if (status === 502 || status === 530) return `Can't reach the Ollama tunnel at ${OLLAMA_URL}. Is the laptop on, with Ollama and scripts/ollama-tunnel.mjs running?`;
  if (status === 404 || /not found/i.test(body)) {
    return `Local model "${OLLAMA_MODEL}" is not installed. Run: ollama pull ${OLLAMA_MODEL}`;
  }
  return `Ollama error ${status}: ${body.slice(0, 500)}`;
}

export async function callOllamaJSON<T>(opts: { system: string; prompt: string; image?: ImageInput | null; signal?: AbortSignal }): Promise<T> {
  if (!OLLAMA_MODEL) throw new Error("OLLAMA_MODEL is not set");

  let res: Response;
  try {
    res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(OLLAMA_API_KEY ? { Authorization: `Bearer ${OLLAMA_API_KEY}` } : {}) },
      signal: opts.signal,
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        stream: true,
        format: "json",
        messages: [
          { role: "system", content: opts.system },
          {
            role: "user",
            content: `${opts.prompt}\n\nRespond with a single JSON object only.`,
            ...(opts.image?.data ? { images: [rawBase64(opts.image)] } : {}),
          },
        ],
        // A mild repeat penalty stops small models looping over the same JSON rows.
        options: { num_ctx: NUM_CTX, num_predict: NUM_PREDICT, temperature: 0.1, repeat_penalty: 1.1 },
      }),
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw new Error("Request cancelled.");
    throw new Error(`Can't reach Ollama at ${OLLAMA_URL}. Start the Ollama app (or run "ollama serve") and try again.`);
  }

  if (!res.ok) throw new Error(ollamaErrorMessage(res.status, await res.text()));
  if (!res.body) throw new Error("Ollama returned an empty response");

  // Newline-delimited JSON: one {message:{content}} chunk per line, last one has done:true.
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const json = new JsonEnd();
  let buf = "";
  let text = "";
  let doneReason = "";
  let complete = false;
  const handle = (line: string) => {
    if (!line.trim() || complete) return;
    const chunk = JSON.parse(line);
    if (chunk.error) throw new Error(ollamaErrorMessage(500, String(chunk.error)));
    const piece: string = chunk.message?.content ?? "";
    const end = json.feed(piece);
    text += end >= 0 ? piece.slice(0, end + 1) : piece;
    if (end >= 0) complete = true; // the object is closed: anything after is padding
    if (chunk.done) doneReason = chunk.done_reason ?? "";
  };
  opts.signal?.addEventListener("abort", () => reader.cancel().catch(() => {}));
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      handle(buf.slice(0, nl));
      buf = buf.slice(nl + 1);
    }
    if (complete) {
      // Small models in JSON mode often keep emitting whitespace after the object; stop them.
      await reader.cancel().catch(() => {});
      break;
    }
  }
  if (!complete) handle(buf);

  if (!complete && doneReason === "length") {
    throw new Error(
      `The local model's reply was cut off (limit ${NUM_PREDICT} tokens, context ${NUM_CTX}). It may have started repeating itself: try again, or raise OLLAMA_NUM_PREDICT / OLLAMA_NUM_CTX in .env.`
    );
  }
  if (!text) throw new Error("The local model returned an empty response");
  return parseJSONLoose<T>(text);
}
