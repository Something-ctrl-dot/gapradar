import candidate from "@/data/demo-agent.json";
import snapshot from "@/data/demo-snapshot.json";

import {
  AnalystSchema,
  StrategistSchema,
  CriticSchema
} from "../agents/types";

export function getRecordedAgent() {
  const analyst = AnalystSchema.parse(candidate.analyst);
  const strategist = StrategistSchema.parse(candidate.strategist);
  const revision = StrategistSchema.parse(candidate.revision);
  const critic1 = CriticSchema.parse(candidate.critic1);
  const critic2 = CriticSchema.parse(candidate.critic2);

  if (
    candidate.syntheticData !== true ||
    candidate.sourceRun !== snapshot.sourceRun.id ||
    candidate.targetBrand !== snapshot.recordedAgent.targetBrand ||
    candidate.theme !== snapshot.recordedAgent.theme ||
    candidate.status !== "blocked" ||
    candidate.approvalStatus !== "blocked" ||
    candidate.revisionCount !== 1 ||
    critic1.overall_verdict !== "revise" ||
    critic2.overall_verdict !== "revise"
  ) {
    throw new Error("Recorded agent metadata mismatch");
  }

  const ids = new Set([
    ...analyst.evidence_review_ids,
    ...analyst.evidence_findings.flatMap(
      f => f.supporting_review_ids
    ),
    ...strategist.actions.flatMap(
      a => a.evidence_review_ids
    ),
    ...revision.actions.flatMap(
      a => a.evidence_review_ids
    ),
    ...critic1.issues.flatMap(
      i => i.relevant_evidence_ids
    ),
    ...critic2.issues.flatMap(
      i => i.relevant_evidence_ids
    )
  ]);

  const sources = new Map(
    snapshot.reviews.map(r => [r.review_id, r])
  );

  if (
    candidate.evidence.length !== ids.size ||
    new Set(candidate.evidence.map(r=>r.review_id)).size
      !== ids.size
  ) {
    throw new Error("Evidence count mismatch");
  }

  for (const r of candidate.evidence) {
    const original = sources.get(r.review_id);

    if (
      !ids.has(r.review_id) ||
      !original ||
      original.brand !== r.brand ||
      original.language !== r.language ||
      original.review_text !== r.review_text ||
      original.validationStatus !== r.validationStatus ||
      r.validationStatus !== "validated"
    ) {
      throw new Error("Recorded evidence mismatch");
    }
  }

  return {
    ...candidate,
    analyst,
    strategist,
    revision,
    critic1,
    critic2
  };
}

// Presentation only: preserve the original historical AI output for inspection.
export function explainAgentLimitations(value: string) {
  return value
    .replace(/\bcoverage\.supplied is (\d+) records?\b/g, "$1 review records were supplied to the AI")
    .replace(/\bcoverage\.supplied\b/g, "number of review records supplied to the AI");
}

export const retrospectiveReview = [
  {
    title: "Unsupported product-performance claim",
    detail: "The revised Sales action claims crunch retention for 48 hours without product testing."
  },
  {
    title: "Unsupported audience segmentation",
    detail: "The proposed urban millennial audience is a hypothesis, not a demographic finding."
  },
  {
    title: "Omitted counter-evidence",
    detail: "GR-060, GR-126 and GR-146 contain positive freshness feedback. The Analyst did not adequately acknowledge this."
  },
  {
    title: "Commercial uncertainty",
    detail: "Pilot sizes, cost estimates and KPI thresholds are unverified proposals, not measured outcomes."
  },
  {
    title: "Related review records",
    detail: "Translations and similar reviews may describe related observations rather than independent customers."
  }
];
