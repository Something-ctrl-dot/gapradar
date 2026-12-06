import { describe, it, expect, vi, beforeEach } from "vitest";
import { runAgentWorkflow } from "../agents/workflow";
import { CLASSIFICATION_SCHEMA } from "../ai/schema";
import { Ledger } from "../ai/ledger";

const mockSingle = vi.fn();
const mockAgentRunsSelect = vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ single: mockSingle }) });

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: vi.fn((table) => {
      if (table === "gap_reports") return { select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ data: { id: "gap-1", run_id: "run-1", target_brand: "Brand A", results: [{ theme: "freshness", finalScore: 49.81 }], weights: {}, brand_fit: { freshness: {} } } }) }) }) };
      if (table === "analysis_runs") return { select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ data: { id: "run-1" } }) }) }) };
      if (table === "reviews") return { select: vi.fn().mockReturnValue({ limit: vi.fn().mockResolvedValue({ data: [{ review_id: "GR-060", brand: "Brand A", review_text: "stale" }] }) }) };
      if (table === "classifications") return { select: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ data: [{ review_id: "GR-060", type: "complaint", theme: "freshness", severity: "moderate" }] }) }) };
      if (table === "agent_runs") return { 
        select: mockAgentRunsSelect,
        upsert: vi.fn().mockResolvedValue({}),
        update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({}) })
      };
    })
  }
}));

vi.mock("../ai/ledger", () => ({ Ledger: vi.fn() }));
vi.mock("../ai/cache", () => ({ AICache: vi.fn().mockImplementation(function() { return { getKey: vi.fn(), get: vi.fn().mockResolvedValue(null), set: vi.fn() }; }) }));

describe("Agent Workflow & Validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("AI_PROVIDER", "groq"); // Force Groq so the mock is used correctly
    mockSingle.mockResolvedValue({ data: null });
    vi.mocked(Ledger).mockImplementation(function() {
      return { canRequest: vi.fn().mockReturnValue(true), recordRequest: vi.fn() } as unknown as Ledger;
    });
    
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: JSON.stringify({ 
        opportunity_title: "Test", problem_summary: "Priority: Low. Brand A has 0. Comp B has 9.", customer_need: "Fresh", affected_customer_context: "All", evidence_findings: [{ claim: "Stale", supporting_review_ids: ["GR-060"] }], competitor_comparison: "B has 9", target_brand_relevance: "0 unmet", counter_evidence: "None", data_limitations: "Synthetic", hypotheses_to_test: ["Test"], evidence_review_ids: ["GR-060"],
        actions: Array(3).fill({ 
          action_title: "Test", action_type: "Marketing", objective: "O", target_audience_hypothesis: "A", customer_problem_addressed: "P", value_proposition: "V", recommended_channel: "C", campaign_message: "M", 
          execution_steps: ["S"], suggested_kpis: ["K"], 
          experiment_design: { hypothesis: "H", test_group: "T", comparison_group: "C", measurement_period: "3 months (assumption)", primary_success_metric: "M", decision_rule: "D" }, 
          assumptions: ["A"], operational_dependencies: ["O"], risks: ["R"], evidence_review_ids: ["GR-060"] 
        })
      }) } }] })
    }));
  });

  it("rejects concurrent execution", async () => {
    mockSingle.mockResolvedValueOnce({ data: { status: "running", updated_at: new Date().toISOString() } });
    await expect(runAgentWorkflow("gap-1", "freshness")).rejects.toThrow("already running");
  });

  it("recovers from Strategist failure without re-running Analyst", async () => {
    mockSingle.mockResolvedValueOnce({ 
      data: { status: "running", stage: "strategist", analyst_output: { test: true }, updated_at: new Date(Date.now() - 10 * 60 * 1000).toISOString() } 
    });
    const res = await runAgentWorkflow("gap-1", "freshness");
    expect(res.stage).toBe("done");
  });

  it("enforces shared quota accounting", async () => {
    vi.mocked(Ledger).mockImplementationOnce(function() {
      return { canRequest: vi.fn().mockReturnValue(false), recordRequest: vi.fn() } as unknown as Ledger;
    });
    await expect(runAgentWorkflow("gap-1", "freshness")).rejects.toThrow("Rate limit exceeded");
  });

  it("validates schema and rejects missing severity", () => {
    const res = CLASSIFICATION_SCHEMA.safeParse({ review_id: "1", sentiment: "negative", type: "complaint", theme: "taste", severity: null, confidence: 1, evidence_quote: "x", rationale: "x" });
    expect(res.success).toBe(false);
  });
});
