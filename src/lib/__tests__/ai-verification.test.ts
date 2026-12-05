import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Orchestrator } from "../ai/orchestrator";
import { POST } from "@/app/api/analyze/route";
import * as fs from "node:fs";

vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    existsSync: vi.fn(() => true),
    mkdirSync: vi.fn(),
    readFileSync: vi.fn(() => JSON.stringify({ minuteTimestamps: [], dayTimestamps: [] })),
    writeFileSync: vi.fn(),
  };
});

describe("Day 3 Remaining Verification", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    
    // Stub Environment
    vi.stubEnv("ENABLE_LIVE_AI", "true");
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("GEMINI_API_KEY", "mock_gemini_key");
    vi.stubEnv("GROQ_API_KEY", "mock_groq_key");
    vi.stubEnv("GEMINI_MODEL", "gemini-mock");
    vi.stubEnv("GROQ_MODEL", "groq-mock");
    
    // Reset FS mock to default valid ledger state (FIXED: replaced `as any` with `vi.mocked`)
    vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify({ minuteTimestamps: [], dayTimestamps: [] }));
    
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("rejects requests if ENABLE_LIVE_AI=false", async () => {
    vi.stubEnv("ENABLE_LIVE_AI", "false");
    const req = new Request("http://localhost:3000/api/analyze", { method: "POST", body: JSON.stringify({ reviews: [], preferredProvider: "gemini" }) });
    const res = await POST(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toContain("disabled");
  });

  it("rejects invalid origins", async () => {
    const req = new Request("http://localhost:3000/api/analyze", {
      method: "POST",
      headers: { "origin": "https://evil.com" },
      body: JSON.stringify({ reviews: [], preferredProvider: "gemini" })
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it("falls back to Groq if Gemini fails", async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new Error("Gemini timeout")) // Gemini fails
      .mockResolvedValueOnce({ ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify([{ review_id: "1", sentiment: "positive", type: "praise", theme: "taste", severity: null, confidence: 0.9, evidence_quote: "good", rationale: "ok" }]) } }] }) }); // Groq succeeds
    vi.stubGlobal("fetch", fetchMock);

    const orch = new Orchestrator();
    const res = await orch.analyzeBatch([{ review_id: "1", text: "good", language: "en" }], "gemini");
    expect(res.providerUsed).toBe("groq");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("counts retries against the ledger", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("Timeout"));
    vi.stubGlobal("fetch", fetchMock);
    
    const orch = new Orchestrator();
    await expect(orch.analyzeBatch([{ review_id: "1", text: "test", language: "en" }], "gemini")).rejects.toThrow();
    
    // Since fetch fails twice (Gemini + Groq fallback), 2 requests should be recorded
    expect(fs.writeFileSync).toHaveBeenCalled(); 
  });

  it("redacts PII before sending to provider", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ 
      ok: true, 
      json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify([{ review_id: "1", sentiment: "neutral", type: "question", theme: "other", severity: null, confidence: 0.9, evidence_quote: "[EMAIL]", rationale: "ok" }]) }] } }] }) 
    });
    vi.stubGlobal("fetch", fetchMock);
    
    const orch = new Orchestrator();
    await orch.analyzeBatch([{ review_id: "1", text: "Contact me at test@test.com", language: "en" }], "gemini");
    
    // Inspect what was actually sent in the fetch body
    const requestBody = JSON.parse(fetchMock.mock.calls[0][1].body);
    const sentText = requestBody.contents[0].parts[0].text;
    expect(sentText).not.toContain("test@test.com");
    expect(sentText).toContain("[EMAIL]");
  });
});
