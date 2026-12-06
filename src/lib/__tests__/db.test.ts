import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST as LabelPOST } from "@/app/api/label/route";

const mockInsert = vi.fn();

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: vi.fn(() => ({
      insert: mockInsert,
    }))
  }
}));

describe("Day 4 DB Protections & Validation", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("rejects invalid manual label payloads", async () => {
    const req = new Request("http://localhost:3000/api/label", {
      method: "POST",
      body: JSON.stringify({ review_id: "1", sentiment: "happy", type: "praise", theme: "taste", severity: null }) // Invalid sentiment
    });
    const res = await LabelPOST(req);
    expect(res.status).toBe(400);
  });

  it("prevents duplicate submissions by failing gracefully", async () => {
    mockInsert.mockResolvedValueOnce({ error: { message: "duplicate key value violates unique constraint" } });
    
    const req = new Request("http://localhost:3000/api/label", {
      method: "POST",
      body: JSON.stringify({ review_id: "1", sentiment: "positive", type: "praise", theme: "taste", severity: null })
    });
    const res = await LabelPOST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain("duplicate key");
  });

  it("handles database connection failures gracefully", async () => {
    mockInsert.mockRejectedValueOnce(new Error("Connection refused"));
    
    const req = new Request("http://localhost:3000/api/label", {
      method: "POST",
      body: JSON.stringify({ review_id: "1", sentiment: "positive", type: "praise", theme: "taste", severity: null })
    });
    const res = await LabelPOST(req);
    expect(res.status).toBe(400);
  });
});
