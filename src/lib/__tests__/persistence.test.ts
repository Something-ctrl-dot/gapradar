import {
  describe,it,expect,vi,beforeEach,afterEach
} from "vitest";

import type {
  ClassificationResult
} from "../ai/schema";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn()
}));

vi.mock("../supabase", () => ({
  supabase: { rpc: mocks.rpc }
}));

import {
  persistAnalysisBatch
} from "../ai/persistence";

const reviews = [
  {
    review_id:"GR-062",
    text:"The snacks are not fresh.",
    language:"en"
  },
  {
    review_id:"GR-063",
    text:"The pack needs improvement.",
    language:"en"
  }
];

const results: ClassificationResult[] = reviews.map(r=>({
  review_id:r.review_id,
  sentiment:"negative",
  type:"complaint",
  theme:"freshness",
  severity:"moderate",
  confidence:0.9,
  evidence_quote:r.text,
  rationale:"Synthetic test",
  provider:"gemini",
  model:"test-model"
}));

describe("Atomic analysis persistence",()=>{
  beforeEach(()=>{
    vi.resetAllMocks();
    vi.stubEnv("ENABLE_DATABASE","true");
    mocks.rpc.mockResolvedValue({
      data:"test-run-id",
      error:null
    });
  });

  afterEach(()=>{
    vi.unstubAllEnvs();
  });

  it("persists a complete batch in one RPC",async()=>{
    expect(await persistAnalysisBatch(reviews,results))
      .toBe("test-run-id");

    expect(mocks.rpc).toHaveBeenCalledOnce();

    expect(mocks.rpc).toHaveBeenCalledWith(
      "save_analysis_batch",
      {
        p_reviews:reviews,
        p_results:results,
        p_provider:"gemini",
        p_model:"test-model"
      }
    );
  });

  it("rejects incomplete results",async()=>{
    await expect(
      persistAnalysisBatch(reviews,results.slice(0,1))
    ).rejects.toThrow(/Incomplete/);

    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("rejects duplicate results",async()=>{
    await expect(
      persistAnalysisBatch(reviews,[results[0],results[0]])
    ).rejects.toThrow(/duplicate/);

    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("rejects unknown review identities",async()=>{
    await expect(persistAnalysisBatch(reviews,[
      results[0],
      {...results[1],review_id:"UNKNOWN"}
    ])).rejects.toThrow(/identity/);
  });

  it("requires provider and model provenance",async()=>{
    await expect(persistAnalysisBatch(reviews,[
      results[0],
      {...results[1],model:""}
    ])).rejects.toThrow(/provenance/);
  });

  it("preserves mixed provider provenance",async()=>{
    await persistAnalysisBatch(reviews,[
      results[0],
      {...results[1],provider:"groq",model:"other-model"}
    ]);

    expect(mocks.rpc.mock.calls[0][1].p_provider)
      .toBe("mixed");

    expect(mocks.rpc.mock.calls[0][1].p_model)
      .toBe("mixed");
  });

  it("propagates persistence failure without retrying",async()=>{
    mocks.rpc.mockResolvedValue({
      data:null,
      error:{message:"Internal database error"}
    });

    await expect(
      persistAnalysisBatch(reviews,results)
    ).rejects.toThrow("Analysis persistence failed.");

    expect(mocks.rpc).toHaveBeenCalledOnce();
  });

  it("does not write when database mode is disabled",async()=>{
    vi.stubEnv("ENABLE_DATABASE","false");

    expect(await persistAnalysisBatch(reviews,results))
      .toBeUndefined();

    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
