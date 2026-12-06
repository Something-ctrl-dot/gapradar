import { z } from "zod";

export const AnalystSchema = z.object({
  opportunity_title: z.string(),
  problem_summary: z.string(),
  customer_need: z.string(),
  affected_customer_context: z.string(),
  evidence_findings: z.array(z.object({
    claim: z.string(),
    supporting_review_ids: z.array(z.string())
  })),
  competitor_comparison: z.string(),
  target_brand_relevance: z.string(),
  counter_evidence: z.string(),
  data_limitations: z.string(),
  hypotheses_to_test: z.array(z.string()),
  evidence_review_ids: z.array(z.string())
});

export const StrategistSchema = z.object({
  actions: z.array(z.object({
    action_title: z.string(),
    action_type: z.enum(["Marketing", "Sales", "Offer"]),
    objective: z.string(),
    target_audience_hypothesis: z.string(),
    customer_problem_addressed: z.string(),
    value_proposition: z.string(),
    recommended_channel: z.string(),
    campaign_message: z.string(),
    execution_steps: z.array(z.string()),
    suggested_kpis: z.array(z.string()),
    experiment_design: z.object({
      hypothesis: z.string(),
      test_group: z.string(),
      comparison_group: z.string(),
      measurement_period: z.string(),
      primary_success_metric: z.string(),
      decision_rule: z.string()
    }),
    assumptions: z.array(z.string()),
    operational_dependencies: z.array(z.string()),
    risks: z.array(z.string()),
    evidence_review_ids: z.array(z.string())
  })).length(3)
});

export type AnalystOutput = z.infer<typeof AnalystSchema>;
export type StrategistOutput = z.infer<typeof StrategistSchema>;

export type AgentState = {
  runId: string;
  gapReportId: string;
  theme: string;
  analystOutput: AnalystOutput | null;
  strategistOutput: StrategistOutput | null;
  analystProvider: string | null;
  analystModel: string | null;
  strategistProvider: string | null;
  strategistModel: string | null;
  error: string | null;
  stage: "start" | "analyst" | "strategist" | "done" | "failed";
  inputFingerprint: string;
};
