import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Build a fake streaming /api/chat response from NDJSON lines, split at awkward points. */
function ndjsonResponse(lines: object[], status = 200) {
  const text = lines.map((l) => JSON.stringify(l)).join("\n") + "\n";
  const enc = new TextEncoder();
  const mid = Math.floor(text.length / 2);
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(enc.encode(text.slice(0, mid)));
      c.enqueue(enc.encode(text.slice(mid)));
      c.close();
    },
  });
  return new Response(body, { status });
}

describe("callOllamaJSON", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.OLLAMA_MODEL = "qwen2.5vl:7b";
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.OLLAMA_MODEL;
  });

  it("joins streamed chunks and parses the JSON", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      ndjsonResponse([{ message: { content: '{"summary":' } }, { message: { content: '"ok"}' } }, { done: true, done_reason: "stop" }])
    );
    vi.stubGlobal("fetch", fetchMock);
    const { callOllamaJSON } = await import("@/lib/ollama");
    const r = await callOllamaJSON<{ summary: string }>({ system: "s", prompt: "p", image: { data: "data:image/png;base64,QUJD" } });
    expect(r).toEqual({ summary: "ok" });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://localhost:11434/api/chat");
    const sent = JSON.parse(init.body);
    expect(sent.model).toBe("qwen2.5vl:7b");
    expect(sent.format).toBe("json");
    expect(sent.options.num_ctx).toBe(32768);
    expect(sent.options.num_predict).toBe(6144);
    expect(sent.messages[1].images).toEqual(["QUJD"]); // data: prefix stripped
  });

  it("stops reading once the JSON object is complete (ignores trailing padding)", async () => {
    const pad = Array.from({ length: 50 }, () => ({ message: { content: "\n   " } }));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ndjsonResponse([{ message: { content: '{"a":"x}y",' } }, { message: { content: '"b":{"c":1}}' } }, ...pad, { done: true, done_reason: "length" }])));
    const { callOllamaJSON } = await import("@/lib/ollama");
    await expect(callOllamaJSON({ system: "s", prompt: "p" })).resolves.toEqual({ a: "x}y", b: { c: 1 } });
  });

  it("sends OLLAMA_API_KEY as a Bearer token for the tunnel, and explains a wrong token", async () => {
    process.env.OLLAMA_API_KEY = "tunnel-token";
    const fetchMock = vi.fn().mockResolvedValue(ndjsonResponse([{ message: { content: "{}" } }, { done: true }]));
    vi.stubGlobal("fetch", fetchMock);
    const { callOllamaJSON } = await import("@/lib/ollama");
    await callOllamaJSON({ system: "s", prompt: "p" });
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer tunnel-token");
    fetchMock.mockResolvedValue(new Response("Unauthorized", { status: 401 }));
    await expect(callOllamaJSON({ system: "s", prompt: "p" })).rejects.toThrow(/OLLAMA_API_KEY must match/);
    delete process.env.OLLAMA_API_KEY;
  });

  it("explains when Ollama isn't running", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    const { callOllamaJSON } = await import("@/lib/ollama");
    await expect(callOllamaJSON({ system: "s", prompt: "p" })).rejects.toThrow(/ollama serve/);
  });

  it("explains a model that isn't pulled", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response('{"error":"model \\"qwen2.5vl:7b\\" not found, try pulling it first"}', { status: 404 })));
    const { callOllamaJSON } = await import("@/lib/ollama");
    await expect(callOllamaJSON({ system: "s", prompt: "p" })).rejects.toThrow(/ollama pull qwen2.5vl:7b/);
  });

  it("explains a reply cut off by the context window", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ndjsonResponse([{ message: { content: '{"a":' } }, { done: true, done_reason: "length" }])));
    const { callOllamaJSON } = await import("@/lib/ollama");
    await expect(callOllamaJSON({ system: "s", prompt: "p" })).rejects.toThrow(/OLLAMA_NUM_PREDICT/);
  });
});
