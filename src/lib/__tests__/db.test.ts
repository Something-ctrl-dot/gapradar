import {
  describe, it, expect, vi, beforeEach
} from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  loadSample: vi.fn()
}));

vi.mock("@/lib/supabase", () => ({
  supabase: { from: mocks.from }
}));

vi.mock("@/lib/manual-source", () => ({
  loadManualSample: mocks.loadSample
}));

import { POST } from "@/app/api/label/route";
import { GET } from "@/app/api/labels/route";
import { LABELER } from "@/lib/manual-labels";

const valid = {
  review_id: "GR-001",
  sentiment: "positive",
  type: "praise",
  theme: "freshness",
  severity: null
};

function request(
  body: unknown,
  origin = "http://localhost:3000"
) {
  return new Request(
    "http://localhost:3000/api/label",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        host: "localhost:3000",
        origin
      },
      body: JSON.stringify(body)
    }
  );
}

function configureDatabase(
  existing: unknown[],
  insertResult: unknown,
  readError: unknown = null
) {
  const lookup = {
    eq: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue({
      data: existing,
      error: readError
    })
  };

  const insert = vi.fn().mockReturnValue({
    select: vi.fn().mockReturnValue({
      single: vi.fn().mockResolvedValue(insertResult)
    })
  });

  mocks.from.mockReturnValue({
    select: vi.fn().mockReturnValue(lookup),
    insert
  });

  return { insert, lookup };
}

beforeEach(() => {
  mocks.from.mockReset();
  mocks.loadSample.mockReset();

  mocks.loadSample.mockResolvedValue([
    { review_id: "GR-001" }
  ]);
});

describe("Manual label database protections", () => {
  it("rejects invalid label payloads", async () => {
    const res = await POST(request({
      ...valid,
      sentiment: ""
    }));

    expect(res.status).toBe(400);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("rejects reviews outside the evaluation cohort", async () => {
    const res = await POST(request({
      ...valid,
      review_id: "UNKNOWN"
    }));

    expect(res.status).toBe(400);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("prevents an existing label from being submitted again", async () => {
    const { insert, lookup } = configureDatabase(
      [{ id: "existing-label" }],
      null
    );

    const res = await POST(request(valid));

    expect(res.status).toBe(409);
    expect((await res.json()).error)
      .toContain("Already labelled");

    expect(lookup.eq)
      .toHaveBeenCalledWith("labeler_id", LABELER);

    expect(insert).not.toHaveBeenCalled();
  });

  it("handles a concurrent duplicate database conflict", async () => {
    const { insert } = configureDatabase([], {
      data: null,
      error: {
        code: "23505",
        message: "duplicate key"
      }
    });

    const res = await POST(request(valid));

    expect(res.status).toBe(409);
    expect((await res.json()).error)
      .toContain("Already labelled");

    expect(insert).toHaveBeenCalledTimes(1);
  });

  it("saves a valid independent label", async () => {
    const label = {
      ...valid,
      id: "new-label",
      labeler_id: LABELER
    };

    const { insert } = configureDatabase([], {
      data: label,
      error: null
    });

    const res = await POST(request(valid));

    expect(res.status).toBe(200);
    expect((await res.json()).label).toEqual(label);

    expect(insert).toHaveBeenCalledWith({
      ...valid,
      labeler_id: LABELER
    });
  });

  it("handles database lookup failure safely", async () => {
    const { insert } = configureDatabase(
      [],
      null,
      { message: "Connection failed" }
    );

    const res = await POST(request(valid));

    expect(res.status).toBe(500);
    expect(insert).not.toHaveBeenCalled();
  });

  it("handles non-duplicate insert failures", async () => {
    configureDatabase([], {
      data: null,
      error: {
        code: "XX000",
        message: "Internal database details"
      }
    });

    const res = await POST(request(valid));

    expect(res.status).toBe(500);
    expect((await res.json()).error)
      .toBe("Unable to save label");
  });

  it("handles saved-label retrieval failure", async () => {
    mocks.from.mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          order: vi.fn().mockResolvedValue({
            data: null,
            error: { message: "Connection failed" }
          })
        })
      })
    });

    const res = await GET(new Request(
      "http://localhost:3000/api/labels",
      { headers: { host: "localhost:3000" } }
    ));

    expect(res.status).toBe(500);
  });

  it("rejects cross-origin label submissions", async () => {
    const res = await POST(
      request(valid, "https://example.com")
    );

    expect(res.status).toBe(403);
    expect(mocks.from).not.toHaveBeenCalled();
  });
});
