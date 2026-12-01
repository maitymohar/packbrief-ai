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
// 32k fits a 2400px artwork (~7k image tokens on Qwen2.5-VL) plus prompts, audit JSON and the reply.
const NUM_CTX = Number(process.env.OLLAMA_NUM_CTX) || 32768;

export function hasOllama() {
  return Boolean(process.env.OLLAMA_MODEL);
}

/** Ollama wants raw base64, without the data: URL prefix. */
function rawBase64(img: ImageInput) {
  const m = img.data.match(/^data:[^;]+;base64,(.*)$/);
  return m ? m[1] : img.data;
}

export function ollamaErrorMessage(status: number, body: string): string {
  if (status === 404 || /not found/i.test(body)) {
    return `Local model "${OLLAMA_MODEL}" is not installed. Run: ollama pull ${OLLAMA_MODEL}`;
  }
  return `Ollama error ${status}: ${body.slice(0, 500)}`;
}

export async function callOllamaJSON<T>(opts: { system: string; prompt: string; image?: ImageInput | null }): Promise<T> {
  if (!OLLAMA_MODEL) throw new Error("OLLAMA_MODEL is not set");

  let res: Response;
  try {
    res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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
        options: { num_ctx: NUM_CTX, temperature: 0.1 },
      }),
    });
  } catch {
    throw new Error(`Can't reach Ollama at ${OLLAMA_URL}. Start the Ollama app (or run "ollama serve") and try again.`);
  }

  if (!res.ok) throw new Error(ollamaErrorMessage(res.status, await res.text()));
  if (!res.body) throw new Error("Ollama returned an empty response");

  // Newline-delimited JSON: one {message:{content}} chunk per line, last one has done:true.
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let text = "";
  let doneReason = "";
  const handle = (line: string) => {
    if (!line.trim()) return;
    const chunk = JSON.parse(line);
    if (chunk.error) throw new Error(ollamaErrorMessage(500, String(chunk.error)));
    text += chunk.message?.content ?? "";
    if (chunk.done) doneReason = chunk.done_reason ?? "";
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      handle(buf.slice(0, nl));
      buf = buf.slice(nl + 1);
    }
  }
  handle(buf);

  if (doneReason === "length") {
    throw new Error(`The local model ran out of room (context ${NUM_CTX} tokens). Raise OLLAMA_NUM_CTX in .env or use a smaller image.`);
  }
  if (!text) throw new Error("The local model returned an empty response");
  return parseJSONLoose<T>(text);
}
