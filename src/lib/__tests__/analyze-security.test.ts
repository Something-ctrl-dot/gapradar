import {
  describe,it,expect,vi,beforeEach,afterEach
} from "vitest";

const mocks = vi.hoisted(() => ({
  analyze: vi.fn(),
  lookup: vi.fn()
}));

vi.mock("@/lib/ai/orchestrator", () => ({
  Orchestrator: class {
    analyzeBatch = mocks.analyze;
  }
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        in: mocks.lookup
      })
    })
  }
}));

import { POST } from "@/app/api/analyze/route";

const review = {
  review_id: "GR-062",
  text: "The snacks are not fresh.",
  language: "en"
};

const payload = {
  reviews: [review],
  preferredProvider: "gemini"
};

const stored = {
  review_id: review.review_id,
  review_text: review.text,
  language: review.language
};

function request(
  body: unknown = payload,
  headers: Record<string,string> = {},
  raw = false
) {
  return new Request(
    "http://localhost:3000/api/analyze",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...headers
      },
      body: raw ? String(body) : JSON.stringify(body)
    }
  );
}

describe("Analysis API security", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("ENABLE_LIVE_AI", "true");
    vi.stubEnv("ENABLE_DATABASE", "false");

    mocks.analyze.mockResolvedValue({
      results: [],
      cached: 0,
      failed: 0,
      providerUsed: "gemini",
      modelUsed: "test-only"
    });

    mocks.lookup.mockResolvedValue({
      data: [stored],
      error: null
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("accepts valid local input", async () => {
    expect((await POST(request())).status).toBe(200);
    expect(mocks.analyze).toHaveBeenCalledWith(
      [review], "gemini"
    );
  });

  it("rejects deceptive localhost origins", async () => {
    const r = await POST(request(payload, {
      origin: "https://localhost.example.test"
    }));

    expect(r.status).toBe(403);
    expect(mocks.analyze).not.toHaveBeenCalled();
  });

  it("rejects cross-site requests", async () => {
    const r = await POST(request(payload, {
      "sec-fetch-site": "cross-site"
    }));

    expect(r.status).toBe(403);
    expect(mocks.analyze).not.toHaveBeenCalled();
  });

  it("blocks production execution", async () => {
    vi.stubEnv("NODE_ENV", "production");

    expect((await POST(request())).status).toBe(403);
    expect(mocks.analyze).not.toHaveBeenCalled();
  });

  it("requires JSON media type", async () => {
    const r = await POST(request(payload, {
      "Content-Type": "text/plain"
    }));

    expect(r.status).toBe(415);
  });

  it("rejects malformed JSON", async () => {
    expect((await POST(
      request("{", {}, true)
    )).status).toBe(400);
  });

  it("rejects oversized bodies without relying on headers", async () => {
    expect((await POST(
      request("x".repeat(70000), {}, true)
    )).status).toBe(413);

    expect(mocks.analyze).not.toHaveBeenCalled();
  });

  it("rejects unsupported languages", async () => {
    expect((await POST(request({
      ...payload,
      reviews: [{ ...review, language: "unknown" }]
    }))).status).toBe(400);
  });

  it("rejects duplicate review IDs", async () => {
    expect((await POST(request({
      ...payload,
      reviews: [review, review]
    }))).status).toBe(400);

    expect(mocks.analyze).not.toHaveBeenCalled();
  });

  it("rejects batches above five reviews", async () => {
    expect((await POST(request({
      ...payload,
      reviews: Array.from({ length: 6 }, (_, i) => ({
        ...review,
        review_id: `R-${i}`
      }))
    }))).status).toBe(400);
  });

  it("accepts exact database source matches", async () => {
    vi.stubEnv("ENABLE_DATABASE", "true");

    expect((await POST(request())).status).toBe(200);
    expect(mocks.lookup).toHaveBeenCalledWith(
      "review_id", [review.review_id]
    );
    expect(mocks.analyze).toHaveBeenCalledOnce();
  });

  it("rejects substituted review text", async () => {
    vi.stubEnv("ENABLE_DATABASE", "true");

    expect((await POST(request({
      ...payload,
      reviews: [{ ...review, text: "Different source text" }]
    }))).status).toBe(409);

    expect(mocks.analyze).not.toHaveBeenCalled();
  });

  it("rejects substituted language", async () => {
    vi.stubEnv("ENABLE_DATABASE", "true");

    expect((await POST(request({
      ...payload,
      reviews: [{ ...review, language: "hi" }]
    }))).status).toBe(409);

    expect(mocks.analyze).not.toHaveBeenCalled();
  });

  it("rejects missing database sources", async () => {
    vi.stubEnv("ENABLE_DATABASE", "true");

    mocks.lookup.mockResolvedValue({
      data: [], error: null
    });

    expect((await POST(request())).status).toBe(409);
    expect(mocks.analyze).not.toHaveBeenCalled();
  });

  it("fails closed when source lookup fails", async () => {
    vi.stubEnv("ENABLE_DATABASE", "true");

    mocks.lookup.mockResolvedValue({
      data: null,
      error: { message: "Internal diagnostic" }
    });

    const response = await POST(request());

    expect(response.status).toBe(503);
    expect(await response.text())
      .not.toContain("Internal diagnostic");

    expect(mocks.analyze).not.toHaveBeenCalled();
  });
});
