import snapshot from "@/data/demo-snapshot.json";
import { CLASSIFICATION_SCHEMA } from "../ai/schema";

import type {
  DashboardRun,
  JoinedReview
} from "../dashboard/types";

const statuses = new Map(
  snapshot.reviews.map(r => [
    r.review_id,
    r.validationStatus
  ])
);

export function demoStatus(id: string) {
  return statuses.get(id) ?? "unknown";
}

export function demoCoverage(
  rows: Pick<JoinedReview, "review_id">[]
) {
  return {
    total: rows.length,
    accepted: rows.filter(
      r => demoStatus(r.review_id) === "validated"
    ).length,
    invalidSchema: rows.filter(
      r => demoStatus(r.review_id) === "invalid-schema"
    ).length,
    invalidEvidence: rows.filter(
      r => demoStatus(r.review_id) === "invalid-evidence"
    ).length
  };
}

export function getDemoDashboard(): {
  runs: DashboardRun[];
  data: JoinedReview[];
} {
  const data: JoinedReview[] = snapshot.reviews.map(r => {
    let classification = null;

    if (r.validationStatus === "validated") {
      if (!r.classification) {
        throw new Error("Missing recorded classification.");
      }

      classification = CLASSIFICATION_SCHEMA.parse({
        ...r.classification,
        rationale: "",
        provider: r.classification.provider ?? undefined,
        model: r.classification.model ?? undefined
      });

      if (
        classification.review_id !== r.review_id ||
        !classification.evidence_quote.trim() ||
        !r.review_text.includes(
          classification.evidence_quote.trim()
        )
      ) {
        throw new Error("Recorded evidence mismatch.");
      }
    }

    return {
      review_id: r.review_id,
      brand: r.brand,
      product: r.product,
      review_text: r.review_text,
      rating: r.rating,
      language: r.language,
      classification
    };
  });

  const coverage = demoCoverage(data);

  if (
    data.length !== snapshot.quality.records ||
    new Set(data.map(r=>r.review_id)).size !== data.length ||
    coverage.accepted !== snapshot.quality.evidenceValid ||
    coverage.invalidSchema !== snapshot.quality.schemaInvalid ||
    coverage.invalidEvidence !== snapshot.quality.evidenceInvalid
  ) {
    throw new Error("Recorded snapshot reconciliation failed.");
  }

  return {
    runs: [{
      id: snapshot.sourceRun.id,
      provider: "Recorded AI outputs",
      model: "Historical snapshot",
      status: "completed",
      total_reviews: snapshot.sourceRun.totalReviews,
      completed_reviews: data.length,
      created_at: snapshot.sourceRun.createdAt
    }],
    data
  };
}
