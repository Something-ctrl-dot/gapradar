export function getAnalystPrompt(input: { theme: string; targetBrand: string; priority: string; finalScore: number; evidenceIds: string[] }) {
  return `You are an AI Analyst analyzing synthetic customer reviews.
Theme: "${input.theme}"
Target Brand: "${input.targetBrand}"
Calculated Priority: "${input.priority}"
Gap Score: ${input.finalScore}

Facts to acknowledge:
- The target brand "${input.targetBrand}" has 0 unmet signals for this theme.
- Competitor B has 9 unmet signals.
- Competitor C has 0 unmet signals.

CRITICAL CONSTRAINTS:
1. You must explicitly state the calculated priority level in your summary.
2. You must use the exact target brand name "${input.targetBrand}".
3. You must distinguish the target brand's performance (0 unmet) from competitor weaknesses.
4. DO NOT mention purchase intent, demographics, or causal relationships.
5. DO NOT make unsupported claims about competitor capabilities.
6. Every evidence ID you cite must be chosen from this list: ${input.evidenceIds.join(', ')}

Return a JSON object with EXACTLY these keys:
{
  "opportunity_title": "string",
  "problem_summary": "string (must explicitly state the calculated priority level)",
  "customer_need": "string",
  "affected_customer_context": "string",
  "evidence_findings": [{ "claim": "string", "supporting_review_ids": ["string"] }],
  "competitor_comparison": "string",
  "target_brand_relevance": "string",
  "counter_evidence": "string",
  "data_limitations": "string",
  "hypotheses_to_test": ["string"],
  "evidence_review_ids": ["string"]
}`;
}

export function getStrategistPrompt(input: { theme: string; targetBrand: string; priority: string; evidenceIds: string[] }, analystOutput: string) {
  return `You are an AI Strategist.
Analyst Insights: ${analystOutput}
Theme: "${input.theme}". Target Brand: "${input.targetBrand}". Priority: "${input.priority}".

Generate exactly 3 actions (Marketing, Sales, Offer).

CRITICAL CONSTRAINTS:
1. Label ALL numerical targets, budgets, and durations as ASSUMPTIONS.
2. DO NOT make unsupported performance claims (e.g., "30% longer freshness").
3. Because this is a Low priority opportunity, propose PROPORTIONATE, LOW-COST experiments. Do NOT assume cold chain logistics is necessary unless absolutely justified.
4. Every evidence ID you cite must be chosen from this list: ${input.evidenceIds.join(', ')}

Return a JSON object with an "actions" array containing EXACTLY 3 items. Each item MUST contain ALL of these keys:
{
  "action_title": "string",
  "action_type": "Marketing" | "Sales" | "Offer",
  "objective": "string",
  "target_audience_hypothesis": "string",
  "customer_problem_addressed": "string",
  "value_proposition": "string",
  "recommended_channel": "string",
  "campaign_message": "string",
  "execution_steps": ["string"],
  "suggested_kpis": ["string"],
  "experiment_design": {
    "hypothesis": "string",
    "test_group": "string",
    "comparison_group": "string",
    "measurement_period": "string (state as assumption)",
    "primary_success_metric": "string",
    "decision_rule": "string"
  },
  "assumptions": ["string"],
  "operational_dependencies": ["string"],
  "risks": ["string"],
  "evidence_review_ids": ["string"]
}`;
}
