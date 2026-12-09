export function getAnalystPrompt(input: { theme: string; targetBrand: string; priority: string; finalScore: number; evidenceIds: string[]; competitorCounts: Record<string, number> }) {
  return `You are an AI Analyst for GapRadar.
Theme: "${input.theme}" | Target Brand: "${input.targetBrand}" | Priority: "${input.priority}" | Gap Score: ${input.finalScore}
Actual competitor unmet counts: ${JSON.stringify(input.competitorCounts)}

RULES:
- State the exact supplied priority and gap score; do not call Low moderate. Counts are unmet records (complaints plus wishes), not necessarily complaints.
- Use the exact brand name "${input.targetBrand}".
- Do NOT mention purchase intent, demographics, or causal claims.
- Evidence IDs must be from: ${input.evidenceIds.join(', ')}
- Acknowledge synthetic data in data_limitations. Use coverage.supplied for the number of supplied records, not the number of vector hits.
- Inspect every supplied review, including praise and mixed sentiment. Counter_evidence must cite actual contrary review IDs and explain limitations; say none supplied only if no such evidence is in context. Translated or paraphrased records may be related.
- Differentiate absence of complaints from proof of quality. Do not generalize to the market.

Return ONLY this JSON object (no markdown, no explanation):

{
  "opportunity_title": "string",
  "problem_summary": "string",
  "customer_need": "string",
  "affected_customer_context": "string",
  "evidence_findings": [{"claim": "string", "supporting_review_ids": ["string"]}],
  "competitor_comparison": "string",
  "target_brand_relevance": "string",
  "counter_evidence": "string",
  "data_limitations": "string",
  "hypotheses_to_test": ["string"],
  "evidence_review_ids": ["string"]
}`;
}

export function getStrategistPrompt(input: { theme: string; targetBrand: string; priority: string; evidenceIds: string[] }, analystOutput: string, revisionFeedback?: string) {
  // Compact the analyst input — only pass key fields to save tokens
  let compactAnalyst = analystOutput;
  try {
    const parsed = JSON.parse(analystOutput);
    compactAnalyst = JSON.stringify({
      title: parsed.opportunity_title,
      problem: parsed.problem_summary,
      need: parsed.customer_need,
      competitor: parsed.competitor_comparison,
    });
  } catch {}

  return `You are a Strategist. Generate 3 marketing actions for GapRadar.

THEME: ${input.theme} | BRAND: ${input.targetBrand} | PRIORITY: ${input.priority}
ANALYST: ${compactAnalyst}
EVIDENCE IDS: ${input.evidenceIds.join(',')}
${revisionFeedback ? `FIX THESE: ${revisionFeedback}` : ""}

RULES:
- Exactly 3 actions, each action_type is one of: Marketing, Sales, Offer (all three used once).
- All durations/numbers must be text like "Assumption: 4 weeks".
- Low priority = small, reversible pilots only. No nationwide or permanent rollout decision.
- Never promise freshness, health, crispness duration or refunds based on reviews. Avoid any guarantee language in campaign messages or value propositions; propose packaging or quality-control tests instead.
- Do not invent commercial terms, discounts, margin increases or operational resources. If a financial term is unknown, say it requires unit economics and approval before the pilot.
- Each numeric target must be explicitly marked Assumption in the field where it occurs. Include a rationale and define relative versus percentage-point change in assumptions. Prefer qualitative rules when no baseline exists. Every decision_rule must require cost or margin assessment and approval before any scaling. In assumptions explicitly state unknown costs must be estimated; never equate unknown cost with low cost.
- Competitor reviews indicate hypotheses, not evidence that the target brand delivers better products. Include both supporting and contrary evidence.
- NO TikTok, NO Clubhouse (India).
- evidence_review_ids must come from EVIDENCE IDS above.

OUTPUT (JSON only, no markdown):
{"actions":[
{"action_title":"string","action_type":"Marketing","objective":"string","target_audience_hypothesis":"string","customer_problem_addressed":"string","value_proposition":"string","recommended_channel":"string","campaign_message":"string","execution_steps":["step1","step2"],"suggested_kpis":["kpi1"],"experiment_design":{"hypothesis":"string","test_group":"string","comparison_group":"string","measurement_period":"Assumption: X weeks","primary_success_metric":"string","decision_rule":"string"},"assumptions":["a1"],"operational_dependencies":["d1"],"risks":["r1"],"evidence_review_ids":["id1"]},
{"action_title":"string","action_type":"Sales","objective":"string","target_audience_hypothesis":"string","customer_problem_addressed":"string","value_proposition":"string","recommended_channel":"string","campaign_message":"string","execution_steps":["step1"],"suggested_kpis":["kpi1"],"experiment_design":{"hypothesis":"string","test_group":"string","comparison_group":"string","measurement_period":"Assumption: X weeks","primary_success_metric":"string","decision_rule":"string"},"assumptions":["a1"],"operational_dependencies":["d1"],"risks":["r1"],"evidence_review_ids":["id1"]},
{"action_title":"string","action_type":"Offer","objective":"string","target_audience_hypothesis":"string","customer_problem_addressed":"string","value_proposition":"string","recommended_channel":"string","campaign_message":"string","execution_steps":["step1"],"suggested_kpis":["kpi1"],"experiment_design":{"hypothesis":"string","test_group":"string","comparison_group":"string","measurement_period":"Assumption: X weeks","primary_success_metric":"string","decision_rule":"string"},"assumptions":["a1"],"operational_dependencies":["d1"],"risks":["r1"],"evidence_review_ids":["id1"]}
]}`;
}

export function getCriticPrompt(input: { theme: string; targetBrand: string; finalScore: number; priority: string; evidenceIds: string[] }, analystOutput: string, strategistOutput: string) {
  return `You are an AI Critic for GapRadar.
Context: Theme "${input.theme}", Target Brand "${input.targetBrand}", Priority "${input.priority}", Gap Score ${input.finalScore}.

Analyst Output: ${analystOutput}
Strategist Output: ${strategistOutput}

EVALUATION RULES (be strict):
1. Evidence: claims must match reviews. Invented evidence = critical.
2. Numbers: unlabeled proposed numbers = major. Do not flag an explicitly labeled assumption merely because no observed data exists; assess its rationale separately. Invented measured ROI/uplift = critical.
3. Marketing: TikTok or Clubhouse for India = critical. Low-priority + expensive campaigns = major.
4. Operations: don't assume fictional brands have capabilities = major.
5. Claims: unverified freshness/health guarantees = critical.
6. Experiments: engagement-only KPIs for national rollout = major. Reject unsupported guarantees, invented commercial terms and premature rollouts even if another issue was corrected.
7. Check actual text, not just IDs. Flag omitted counter-evidence, mismatched priority, and conflation of complaints and wishes. Related translations are not independent observations.
8. Missing cost estimates are unknown, not low cost. Require cost/margin validation before any rollout. Flag unjustified numeric assumptions or ambiguous relative vs percentage-point thresholds. Flag freshness-window copy until validated.

VERDICT:
- "pass" if 0 critical AND 0 major issues.
- "revise" if issues fixable in ONE revision.
- "reject" if fundamentally flawed.

Return ONLY this JSON object (no markdown, no explanation):

{
  "overall_verdict": "pass",
  "executive_summary": "string",
  "evidence_assessment": "string",
  "commercial_feasibility_assessment": "string",
  "risk_assessment": "string",
  "issues": [
    {
      "issue_id": "ISS-001",
      "action_id": "Marketing",
      "category": "numerical",
      "severity": "major",
      "problematic_claim": "string",
      "explanation": "string",
      "relevant_evidence_ids": ["string"],
      "required_correction": "string"
    }
  ],
  "required_revisions": ["string"],
  "recommended_next_steps": ["string"]
}

Category must be one of: evidence, numerical, marketing, operational, claims, experimental
Severity must be one of: minor, major, critical
Always return the COMPLETE JSON object shown above.
Every top-level field is required, including recommended_next_steps.
If there are no issues, set issues and required_revisions to empty arrays.
Do not omit any other fields when returning a pass verdict.
recommended_next_steps must be an array of strings.
Never return only a subset of the required fields.`;
}
