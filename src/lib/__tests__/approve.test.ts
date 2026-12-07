import {
  describe, it, expect, vi, beforeEach
} from "vitest";

import {
  POST as ApprovePOST
} from "@/app/api/agents/approve/route";

const {
  readRun,
  updateRun,
  updateEq,
  updateSelect
} = vi.hoisted(() => ({
  readRun: vi.fn(),
  updateRun: vi.fn(),
  updateEq: vi.fn(),
  updateSelect: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: readRun,
        })),
      })),
      update: updateRun,
    })),
  },
}));


vi.mock("@/lib/agents/validation", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/lib/agents/validation")
  >();

  return {
    ...actual,
    buildTrustedAgentInput: vi.fn(async () => ({
      evidenceIds: ["GR-060"]
    })),
    getAgentFingerprint: vi.fn(() => "verified-source")
  };
});

const validAnalyst = {
  opportunity_title: "Freshness monitoring",
  problem_summary: "Low priority",
  customer_need: "Freshness",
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

const validStrategy = {
  actions: ["Marketing", "Sales", "Offer"].map(type => ({
    action_title: "Test experiment",
    action_type: type,
    objective: "Monitor customer feedback",
    target_audience_hypothesis: "Freshness-focused buyers",
    customer_problem_addressed: "Freshness uncertainty",
    value_proposition: "Test customer interest",
    recommended_channel: "Email",
    campaign_message: "Share your feedback",
    execution_steps: ["Collect feedback"],
    suggested_kpis: ["Response rate"],
    experiment_design: {
      hypothesis: "Test customer interest",
      test_group: "Test customers",
      comparison_group: "Control customers",
      measurement_period: "Assumption: 2 weeks",
      primary_success_metric: "Response rate",
      decision_rule: "Review costs and outcomes"
    },
    assumptions: ["Proposed experiment"],
    operational_dependencies: ["Human approval"],
    risks: ["Limited sample"],
    evidence_review_ids: ["GR-060"]
  }))
};

const criticPass = {
  overall_verdict: "pass",
  executive_summary: "Reviewed",
  evidence_assessment: "Limited evidence",
  commercial_feasibility_assessment: "Pilot only",
  risk_assessment: "Monitor risks",
  issues: [],
  required_revisions: [],
  recommended_next_steps: ["Human review"]
};

function makeRun(
  overrides: Record<string, unknown> = {}
) {
  return {
    id: "run-1",
    status: "done",
    stage: "awaiting_approval",
    approval_status: "pending",
    updated_at: "2026-12-07T00:00:00Z",
    revision_count: 0,
    gap_report_id: "gap-1",
    theme: "freshness",
    input_fingerprint: "verified-source",
    analyst_output: validAnalyst,
    original_strategist_output: validStrategy,
    critic1_output: {
      ...criticPass,
      issues: [],
    },
    ...overrides,
  };
}

async function request(
  overrides: Record<string, unknown> = {},
  decision = "approved"
) {
  readRun.mockResolvedValueOnce({
    data: makeRun(overrides),
    error: null,
  });

  return ApprovePOST(
    new Request(
      "http://localhost:3000/api/agents/approve",
      {
        method: "POST",
        body: JSON.stringify({
          runId: "run-1",
          decision,
          reason: "Test decision",
        }),
      }
    )
  );
}

describe("Approval API", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    updateRun.mockReturnValue({
      eq: updateEq,
    });

    updateEq.mockReturnValue({
      eq: updateEq,
      select: updateSelect,
    });

    updateSelect.mockResolvedValue({
      data: [{ id: "run-1" }],
      error: null,
    });
  });

  it("successfully approves a pending workflow", async () => {
    const res = await request();
    expect(res.status).toBe(200);
    expect((await res.json()).success).toBe(true);
  });

  it("successfully rejects a pending workflow", async () => {
    const res = await request({}, "rejected");
    expect(res.status).toBe(200);
  });

  it("blocks duplicate approval", async () => {
    const res = await request({
      approval_status: "approved",
    });

    expect(res.status).toBe(400);
    expect(updateRun).not.toHaveBeenCalled();
  });

  it("blocks running workflows", async () => {
    const res = await request({
      status: "running",
    });

    expect(res.status).toBe(400);
  });

  it("blocks blocked workflows", async () => {
    const res = await request({
      status: "blocked",
      stage: "blocked",
      approval_status: "blocked",
    });

    expect(res.status).toBe(400);
  });

  it("blocks missing Critic output", async () => {
    const res = await request({
      critic1_output: null,
    });

    expect(res.status).toBe(400);
  });

  it("blocks a revise verdict", async () => {
    const res = await request({
      critic1_output: {
        ...criticPass,
        overall_verdict: "revise",
        issues: [],
      },
    });

    expect(res.status).toBe(400);
  });

  it("blocks a reject verdict", async () => {
    const res = await request({
      critic1_output: {
        overall_verdict: "reject",
        issues: [],
      },
    });

    expect(res.status).toBe(400);
  });

  it("checks final Critic after revision", async () => {
    const res = await request({
      revision_count: 1,
      revised_strategist_output: validStrategy,
      critic1_output: {
        ...criticPass,
        overall_verdict: "revise",
        issues: [],
      },
      critic2_output: {
        ...criticPass,
        overall_verdict: "revise",
        issues: [],
      },
    });

    expect(res.status).toBe(400);
  });

  it("allows a successful revised workflow", async () => {
    const res = await request({
      revision_count: 1,
      revised_strategist_output: validStrategy,
      critic1_output: {
        ...criticPass,
        overall_verdict: "revise",
        issues: [],
      },
      critic2_output: {
        ...criticPass,
        issues: [],
      },
    });

    expect(res.status).toBe(200);
  });

  it("blocks critical issues even with pass", async () => {
    const res = await request({
      critic1_output: {
        overall_verdict: "pass",
        issues: [{ severity: "critical" }],
      },
    });

    expect(res.status).toBe(400);
  });

  it("blocks incomplete workflow history", async () => {
    const res = await request({
      analyst_output: null,
    });

    expect(res.status).toBe(400);
  });

  it("blocks approval when another request wins", async () => {
    updateSelect.mockResolvedValueOnce({
      data: [],
      error: null,
    });

    const res = await request();

    expect(res.status).toBe(409);
    expect(updateEq).toHaveBeenCalledWith(
      "approval_status", "pending"
    );
  });

  it("blocks stale source fingerprints", async () => {
    const res = await request({
      input_fingerprint: "outdated-source",
    });

    expect(res.status).toBe(409);
    expect(updateRun).not.toHaveBeenCalled();
  });

  it("blocks guardrail violations despite Critic pass", async () => {
    const res = await request({
      original_strategist_output: {
        actions: validStrategy.actions.map(action => ({
          ...action,
          recommended_channel: "TikTok"
        }))
      }
    });

    expect(res.status).toBe(400);
    expect(updateRun).not.toHaveBeenCalled();
  });

  it("rejects malformed saved strategy", async () => {
    const res = await request({
      original_strategist_output: { actions: [] }
    });

    expect(res.status).toBe(409);
    expect(updateRun).not.toHaveBeenCalled();
  });

});
