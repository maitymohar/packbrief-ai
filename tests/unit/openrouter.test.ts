import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ok = (body: object) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

describe("callOpenRouterJSON", () => {
  beforeEach(() => {
    vi.resetModules();
    process.env.OPENROUTER_API_KEY = "test-key";
    delete process.env.OPENROUTER_MODEL;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.OPENROUTER_API_KEY;
  });

  it("sends the image and a free model by default, and parses the JSON reply", async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok({ choices: [{ finish_reason: "stop", message: { content: '```json\n{"summary":"ok"}\n```' } }] }));
    vi.stubGlobal("fetch", fetchMock);
    const { callOpenRouterJSON, OPENROUTER_MODEL } = await import("@/lib/openrouter");
    expect(OPENROUTER_MODEL).toMatch(/:free$/);
    const out = await callOpenRouterJSON<{ summary: string }>({ system: "s", prompt: "p", image: { data: "QUJD", mimeType: "image/png" } });
    expect(out.summary).toBe("ok");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(init.headers.Authorization).toBe("Bearer test-key");
    const body = JSON.parse(init.body);
    expect(body.response_format).toEqual({ type: "json_object" });
    expect(body.messages[1].content[0].image_url.url).toBe("data:image/png;base64,QUJD");
  });

  it("uses OPENROUTER_MODEL when set", async () => {
    process.env.OPENROUTER_MODEL = "nvidia/nemotron-3.5-super-vl:free";
    const fetchMock = vi.fn().mockResolvedValue(ok({ choices: [{ message: { content: "{}" } }] }));
    vi.stubGlobal("fetch", fetchMock);
    const { callOpenRouterJSON } = await import("@/lib/openrouter");
    await callOpenRouterJSON({ system: "s", prompt: "p" });
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).model).toBe("nvidia/nemotron-3.5-super-vl:free");
  });

  it("explains a busy free model or a used-up daily allowance", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response('{"error":{"message":"Rate limit exceeded"}}', { status: 429 })));
    const { callOpenRouterJSON } = await import("@/lib/openrouter");
    await expect(callOpenRouterJSON({ system: "s", prompt: "p" })).rejects.toThrow(/busy or this key has used its free requests/);
  });

  it("surfaces an upstream error returned with status 200", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok({ error: { code: 429, message: "Provider returned error" } })));
    const { callOpenRouterJSON } = await import("@/lib/openrouter");
    await expect(callOpenRouterJSON({ system: "s", prompt: "p" })).rejects.toThrow(/busy/);
  });

  it("explains a rejected key", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response('{"error":{"message":"No auth"}}', { status: 401 })));
    const { callOpenRouterJSON } = await import("@/lib/openrouter");
    await expect(callOpenRouterJSON({ system: "s", prompt: "p" })).rejects.toThrow(/OPENROUTER_API_KEY/);
  });
});
