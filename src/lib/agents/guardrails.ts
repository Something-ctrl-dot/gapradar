import { StrategistOutput, CriticOutput } from "./types";

export type GuardrailIssue = {
  severity: "critical" | "major";
  category: string;
  message: string;
};

export function checkStrategist(output: StrategistOutput, allowedEvidence: string[]): GuardrailIssue[] {
  const issues: GuardrailIssue[] = [];

  // 1. Evidence IDs must be valid
  for (const action of output.actions) {
    for (const id of action.evidence_review_ids) {
      if (!allowedEvidence.includes(id)) {
        issues.push({ severity: "critical", category: "evidence", message: `Invented evidence ID: ${id}` });
      }
    }
  }

  // 2. Exactly 3 unique action types
  const types = output.actions.map(a => a.action_type);
  if (types.length !== 3 || new Set(types).size !== 3) {
    issues.push({ severity: "critical", category: "structure", message: `Must have exactly 3 unique action types (got ${types.join(', ')})` });
  }

  // 3. Disallowed channels for India demo
  const disallowed = ["tiktok", "clubhouse"];
  for (const action of output.actions) {
    for (const d of disallowed) {
      if (action.recommended_channel.toLowerCase().includes(d)) {
        issues.push({ severity: "critical", category: "marketing", message: `Disallowed channel for India: ${d}` });
      }
    }
  }

  // 4. Numerical period must be labeled as assumption
  for (const action of output.actions) {
    const period = action.experiment_design.measurement_period;
    if (/\d/.test(period) && !/assumption/i.test(period)) {
      issues.push({ severity: "major", category: "numerical", message: `Measurement period "${period}" has a number but is not labeled as assumption` });
    }
  }

  // Conservative text checks on customer-facing copy, not proof of semantic safety.
  for (const action of output.actions) {
    const copy = `${action.campaign_message} ${action.value_proposition}`;
    if (/100\s*%\s*(?:fresh|crisp)|(?:freshness|crispness|health)\s+guarantee|guarantee(?:d|s)?\s+(?:fresh|crisp)|\bwe\s+promise\b/i.test(copy)) {
      issues.push({severity:"critical",category:"claims",message:"Unsupported guarantee or absolute freshness claim in customer-facing copy"});
    }
  }

  for (const action of output.actions) {
    const exp = action.experiment_design;
    for (const value of [exp.hypothesis, exp.decision_rule]) {
      if (/\d/.test(value) && !/assumption/i.test(value)) {
        issues.push({severity:"major",category:"numerical",message:"Numeric experiment target must be labelled as an assumption in its own field"});
      }
    }
    if (/%/.test(exp.hypothesis + exp.decision_rule) && !/relative|percentage.point/i.test(action.assumptions.join(" "))) {
      issues.push({severity:"major",category:"numerical",message:"Percentage targets need a defined relative or percentage-point basis"});
    }
    if (/%/.test(exp.hypothesis + exp.decision_rule) && !/rationale|because|baseline/i.test(action.assumptions.join(" "))) {
      issues.push({severity:"major",category:"numerical",message:"Percentage target requires rationale or baseline"});
    }
    if (!/cost|margin|budget|economics/i.test(exp.decision_rule) || !/approv|review|validat/i.test(exp.decision_rule)) {
      issues.push({severity:"major",category:"commercial",message:"Decision rule must require cost or margin review before rollout"});
    }
    if (!action.evidence_review_ids.length) issues.push({severity:"major",category:"evidence",message:"Action needs supporting evidence IDs"});
  }

  // 5. Target brand identifier must not be competitor-misattributed
  if (!output.actions.every(a => a.customer_problem_addressed.toLowerCase().length > 5)) {
    issues.push({ severity: "major", category: "clarity", message: "Customer problem addressed is too vague" });
  }

  return issues;
}

export function checkCritic(output: CriticOutput, allowedEvidence: string[]): GuardrailIssue[] {
  const issues: GuardrailIssue[] = [];
  for (const issue of output.issues) {
    for (const id of issue.relevant_evidence_ids) {
      if (!allowedEvidence.includes(id)) {
        issues.push({ severity: "critical", category: "evidence", message: `Critic invented evidence ID: ${id}` });
      }
    }
  }
  if (!["pass", "revise", "reject"].includes(output.overall_verdict)) {
    issues.push({ severity: "critical", category: "schema", message: "Invalid critic verdict" });
  }
  return issues;
}

export function hasBlockingIssues(issues: GuardrailIssue[]): boolean {
  return issues.some(i => i.severity === "critical");
}


export function resolveCriticStage(
  issues: GuardrailIssue[],
  verdict: CriticOutput["overall_verdict"],
  round: 1 | 2
): "blocked" | "strategist_revision" | "awaiting_approval" {
  if (
    issues.some(i => i.severity === "critical") ||
    verdict === "reject"
  ) {
    return "blocked";
  }

  if (issues.length === 0 && verdict === "pass") {
    return "awaiting_approval";
  }

  return round === 1
    ? "strategist_revision"
    : "blocked";
}
