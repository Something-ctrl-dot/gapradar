import { describe, it, expect, vi, beforeEach } from "vitest";
import { runAgentWorkflow } from "../agents/workflow";
import { CLASSIFICATION_SCHEMA } from "../ai/schema";
import { checkStrategist, hasBlockingIssues } from "../agents/guardrails";
import { Ledger } from "../ai/ledger";
import { AICache } from "../ai/cache";
import type { StrategistOutput } from "../agents/types";


function fixtureReviews() {
  return ["Brand A", "Brand B", "Brand C"].flatMap(
    (brand, b) => Array.from({ length: 10 }, (_, i) => ({
      review_id: b === 0 && i === 0
        ? "GR-060" : `TEST-${b}-${i}`,
      brand,
      product: "Test snack",
      review_text: "Freshness feedback",
      rating: 4,
      language: "en"
    }))
  );
}

function fixtureClassifications() {
  return fixtureReviews().map((r, i) => {
    const complaint = i >= 10 && i < 13;

    return {
      review_id: r.review_id,
      sentiment: complaint ? "negative" : "positive",
      type: complaint ? "complaint" : "praise",
      theme: "freshness",
      severity: complaint ? "moderate" : null,
      confidence: 0.9,
      evidence_quote: "Freshness feedback",
      rationale: "Automated test fixture",
      provider: "test",
      model: "test"
    };
  });
}

// Top-level mocks (Vitest hoists these)
const mockInsert = vi.fn();
const mockUpdateEq = vi.fn();
const mockSelectSingle = vi.fn();

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: vi.fn((table: string) => {
      if (table === "gap_reports") return { select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ data: { id: "gap-1", run_id: "run-1", target_brand: "Brand A", results: [{ theme: "freshness", finalScore: 49.81, priority: "Low" }], weights: {
      frequency: 30, frustration: 25,
      competitor: 25, brandFit: 20
    }, brand_fit: {
      freshness: {
        needs: true, positioning: true,
        operations: true, commercial: true,
        rationale: "Test assumption"
      }
    } } }) }) }) };
      if (table === "analysis_runs") return { select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ data: { id: "run-1" } }) }) }) };

        if (table === "reviews") return {
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockImplementation(
              (_column: string, ids: string[]) =>
                Promise.resolve({
                  data: fixtureReviews().filter(
                    r => ids.includes(r.review_id)
                  ),
                  error: null
                })
            )
          })
        };

        if (table === "classifications") return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({
              data: fixtureClassifications(),
              error: null
            })
          })
        };
      if (table === "agent_runs") return {
        select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ single: mockSelectSingle }) }),
        insert: mockInsert,
        update: vi.fn(() => {
          mockUpdateEq();
          const chain = {
            eq: vi.fn(() => chain),
            select: vi.fn().mockResolvedValue({ data: [{ id: "run-1" }], error: null }),
          };
          return chain;
        }),
      };
    }),
  },
}));

vi.mock("../ai/ledger", () => ({ Ledger: vi.fn() }));
vi.mock("../ai/cache", () => ({ AICache: vi.fn() }));

const validAction = { action_title: "A", action_type: "Marketing" as const, objective: "O", target_audience_hypothesis: "A", customer_problem_addressed: "Freshness uncertainty", value_proposition: "V", recommended_channel: "Email", campaign_message: "M", execution_steps: ["S"], suggested_kpis: ["K"], experiment_design: { hypothesis: "H", test_group: "T", comparison_group: "C", measurement_period: "Assumption: 4 weeks", primary_success_metric: "M", decision_rule: "Review costs and obtain approval before rollout" }, assumptions: ["A"], operational_dependencies: ["O"], risks: ["R"], evidence_review_ids: ["GR-060"] };
const validStrategist: StrategistOutput = { actions: [ { ...validAction, action_type: "Marketing" }, { ...validAction, action_type: "Sales" }, { ...validAction, action_type: "Offer" } ] };
const validCritic = { overall_verdict: "pass", executive_summary: "OK", evidence_assessment: "OK", commercial_feasibility_assessment: "OK", risk_assessment: "OK", issues: [], required_revisions: [], recommended_next_steps: [] };

function defaultCacheNoHit() {
  return { getKey: vi.fn(() => "k"), get: vi.fn().mockResolvedValue(null), set: vi.fn() };
}

describe("Agent Workflow & Validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("AI_PROVIDER", "groq");

    // No existing row by default (insert succeeds)
    mockInsert.mockResolvedValue({ error: null });
    mockUpdateEq.mockResolvedValue({ error: null });
    mockSelectSingle.mockResolvedValue({ data: null });

    vi.mocked(Ledger).mockImplementation(function() { return { canRequest: vi.fn().mockReturnValue(true), recordRequest: vi.fn() } as unknown as Ledger; });
    vi.mocked(AICache).mockImplementation(function() { return defaultCacheNoHit() as unknown as AICache; });

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: JSON.stringify({
        ...validCritic, ...validStrategist,
        opportunity_title: "T", problem_summary: "P", customer_need: "N",
        affected_customer_context: "C", evidence_findings: [], competitor_comparison: "C",
        target_brand_relevance: "R", counter_evidence: "X", data_limitations: "D",
        hypotheses_to_test: [], evidence_review_ids: ["GR-060"],
      }) } }] }),
    }));
  });

  it("rejects concurrent execution via unique constraint", async () => {
    mockInsert.mockResolvedValueOnce({ error: { code: "23505", message: "duplicate key" } });
    mockSelectSingle.mockResolvedValueOnce({ data: { id: "existing-run", status: "running", updated_at: new Date().toISOString() } });
    await expect(runAgentWorkflow("gap-1", "freshness")).rejects.toThrow(/already running/);
  });

  it("returns existing completed run instead of re-executing", async () => {
    mockInsert.mockResolvedValueOnce({ error: { code: "23505", message: "duplicate key" } });
    mockSelectSingle.mockResolvedValueOnce({ data: { id: "existing-run", status: "done", approval_status: "approved", stage: "awaiting_approval" } });
    const res = await runAgentWorkflow("gap-1", "freshness") as unknown as Record<string, unknown>;
    expect(res.id).toBe("existing-run");
    expect(res.approval_status).toBe("approved");
  });

  it("persists outputs from cache to DB (cache-hit writes to agent_runs)", async () => {
    const cachedAnalyst = {
      opportunity_title: "Freshness opportunity",
      problem_summary: "Low priority opportunity",
      customer_need: "Consistent freshness",
      affected_customer_context: "Synthetic reviewers",
      evidence_findings: [{
        claim: "Freshness feedback",
        supporting_review_ids: ["GR-060"]
      }],
      competitor_comparison: "Limited evidence",
      target_brand_relevance: "Monitor freshness",
      counter_evidence: "Limited sample",
      data_limitations: "Synthetic data",
      hypotheses_to_test: ["Monitor feedback"],
      evidence_review_ids: ["GR-060"]
    };
    const cachedStrategist = validStrategist;
    const cachedCritic = validCritic;

    // Return cache hit on the first get() calls, then no-hit for others
    let call = 0;
    vi.mocked(AICache).mockImplementation(function() {
      return {
        getKey: vi.fn(() => "k"),
        get: vi.fn(async () => {
          call++;
          if (call === 1) return cachedAnalyst;
          if (call === 2) return cachedStrategist;
          if (call === 3) return cachedCritic;
          return null;
        }),
        set: vi.fn(),
      } as unknown as AICache;
    });

    await runAgentWorkflow("gap-1", "freshness");

    // Verify update was called (cache-hit should still write to DB)
    expect(mockUpdateEq).toHaveBeenCalled();
    // Verify fetch was NOT called (all stages served from cache)
    expect(vi.mocked(fetch)).not.toHaveBeenCalled();
  });

  it("enforces shared quota accounting when cache miss", async () => {
    vi.mocked(Ledger).mockImplementationOnce(function() { return { canRequest: vi.fn().mockReturnValue(false), recordRequest: vi.fn() } as unknown as Ledger; });
    await expect(runAgentWorkflow("gap-1", "freshness")).rejects.toThrow("Rate limit exceeded");
  });

  it("validates schema and rejects missing severity", () => {
    const res = CLASSIFICATION_SCHEMA.safeParse({ review_id: "1", sentiment: "negative", type: "complaint", theme: "taste", severity: null, confidence: 1, evidence_quote: "x", rationale: "x" });
    expect(res.success).toBe(false);
  });

  it("guardrails block disallowed channels (TikTok)", () => {
    const bad = { ...validStrategist, actions: validStrategist.actions.map(a => ({ ...a, recommended_channel: "TikTok" })) } as StrategistOutput;
    const issues = checkStrategist(bad, ["GR-060"]);
    expect(hasBlockingIssues(issues)).toBe(true);
  });

  it("guardrails require labeled assumptions", () => {
    const bad = { ...validStrategist, actions: validStrategist.actions.map(a => ({ ...a, experiment_design: { ...a.experiment_design, measurement_period: "4 weeks" } })) } as StrategistOutput;
    const issues = checkStrategist(bad, ["GR-060"]);
    expect(issues.some(i => i.category === "numerical")).toBe(true);
  });

  it("guardrails reject duplicate action types", () => {
    const bad = { actions: validStrategist.actions.map(a => ({ ...a, action_type: "Marketing" })) } as StrategistOutput;
    const issues = checkStrategist(bad, ["GR-060"]);
    expect(hasBlockingIssues(issues)).toBe(true);
  });
});
