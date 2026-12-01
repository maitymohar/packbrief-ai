import { beforeAll, describe, expect, it } from "vitest";

// Run every route in demo (mock) mode: no API keys, no delay.
beforeAll(() => {
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  delete process.env.OLLAMA_MODEL;
  process.env.PACKBRIEF_MOCK_DELAY_MS = "0";
});

const post = (body: unknown) =>
  new Request("http://localhost/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("POST /api/audit", () => {
  it("rejects a request without email (400)", async () => {
    const { POST } = await import("@/app/api/audit/route");
    const res = await POST(post({ image: "x" }));
    expect(res.status).toBe(400);
  });
  it("returns the demo audit in mock mode", async () => {
    const { POST } = await import("@/app/api/audit/route");
    const res = await POST(post({ email: "Pack size is reducing" }));
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.mode).toBe("mock");
    expect(j.warning).toBeTruthy();
    expect(j.conflicts.length).toBeGreaterThan(0);
    expect(j.hidden_impacts.length).toBeGreaterThan(0);
    expect(j.missing_info.length).toBeGreaterThan(0);
  });
  it("returns 400 with a readable error on malformed JSON", async () => {
    const { POST } = await import("@/app/api/audit/route");
    const res = await POST(new Request("http://localhost/api", { method: "POST", body: "{not json" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBeTruthy();
  });
  it("uses the demo-mode warning when forceMock is set", async () => {
    const { POST } = await import("@/app/api/audit/route");
    const j = await (await POST(post({ email: "x", forceMock: true }))).json();
    expect(j.warning).toMatch(/^Demo mode/);
  });
});

describe("POST /api/brief (errors and warnings)", () => {
  it("returns 400 on malformed JSON", async () => {
    const { POST } = await import("@/app/api/brief/route");
    const res = await POST(new Request("http://localhost/api", { method: "POST", body: "{not json" }));
    expect(res.status).toBe(400);
  });
  it("does not claim keys are missing when forceMock is set", async () => {
    const { POST } = await import("@/app/api/brief/route");
    const j = await (await POST(post({ email: "x", forceMock: true }))).json();
    expect(j.warning).toMatch(/^Demo mode/);
    expect(j.warning).not.toMatch(/API_KEY/);
  });
});

describe("POST /api/brief", () => {
  it("rejects a request without email (400)", async () => {
    const { POST } = await import("@/app/api/brief/route");
    expect((await POST(post({}))).status).toBe(400);
  });
  it("builds a brief from the clarification answers", async () => {
    const { POST } = await import("@/app/api/brief/route");
    const res = await POST(
      post({ email: "x", answers: { conflicts: { C1: { choice: "400g (original point 1)" } }, missing: {} } })
    );
    const j = await res.json();
    expect(j.mode).toBe("mock");
    expect(j.rows.find((r: { element: string }) => r.element === "Servings per pack").new_value).toContain("approx. 9");
    expect(j.locked_elements.length).toBeGreaterThan(0);
  });
  it("works with no answers at all", async () => {
    const { POST } = await import("@/app/api/brief/route");
    const j = await (await POST(post({ email: "x" }))).json();
    expect(j.rows.length).toBeGreaterThan(0);
  });
});

describe("GET /api/provider", () => {
  it("reports demo mode when no keys are set", async () => {
    const { GET } = await import("@/app/api/provider/route");
    const j = await GET().json();
    expect(j).toEqual({ available: [], default: null });
  });
});
