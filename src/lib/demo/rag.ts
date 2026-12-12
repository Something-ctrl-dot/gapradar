import recorded from "@/data/demo-rag.json";
import snapshot from "@/data/demo-snapshot.json";

import {
  ragRequestSchema,
  ragResultSchema
} from "../rag/contracts";

import {
  normalizeEvidence
} from "../rag/evidence";

import { getDemoDashboard } from "./dashboard";

const sourceMap = new Map(
  snapshot.reviews.map(r => [r.review_id, r])
);

export function getRecordedSearches() {
  if (
    recorded.syntheticData !== true ||
    recorded.sourceRun !== snapshot.sourceRun.id
  ) {
    throw new Error("RAG snapshot identity mismatch");
  }

  for (const search of recorded.searches) {
    const request = ragRequestSchema.parse(search.request);

    ragResultSchema.parse({
      results: search.results,
      model: search.model,
      dataset: search.dataset
    });

    const seen = new Set<string>();

    search.results.forEach((hit, index) => {
      const source = sourceMap.get(hit.review_id);

      if (
        !source ||
        seen.has(hit.review_id) ||
        hit.originalRank !== index + 1 ||
        source.review_text !== hit.review_text ||
        source.brand !== hit.brand ||
        source.language !== hit.language ||
        source.validationStatus !== hit.validationStatus
      ) {
        throw new Error("Recorded retrieval identity mismatch");
      }

      seen.add(hit.review_id);

      if (
        index > 0 &&
        search.results[index-1].similarity < hit.similarity
      ) {
        throw new Error("Recorded ranking mismatch");
      }

      const c = source.classification;

      const eligible =
        source.validationStatus === "validated" &&
        Boolean(c) &&
        (!request.theme || c?.theme === request.theme) &&
        (!request.brand || source.brand === request.brand) &&
        (!request.language || source.language === request.language) &&
        (
          request.feedback === "all" ||
          (request.feedback === "unmet" &&
            ["complaint","wish"].includes(c?.type ?? "")) ||
          (request.feedback === "praise" &&
            c?.type === "praise")
        );

      if (
        hit.publicEligible !== eligible ||
        hit.evidenceQuote !== (eligible ? c?.evidence_quote : null)
      ) {
        throw new Error("Public eligibility mismatch");
      }

      const duplicates = snapshot.reviews
        .filter(r =>
          r.review_id !== hit.review_id &&
          normalizeEvidence(r.review_text) ===
            normalizeEvidence(hit.review_text)
        )
        .map(r => r.review_id)
        .sort();

      if (
        JSON.stringify(duplicates) !==
        JSON.stringify([...hit.duplicate_review_ids].sort())
      ) {
        throw new Error("Duplicate metadata mismatch");
      }
    });
  }

  return recorded.searches;
}

export function searchDemoEvidence(
  query: string,
  filters: {
    theme?: string;
    brand?: string;
    language?: string;
  } = {}
) {
  const needle = normalizeEvidence(query);
  const { data } = getDemoDashboard();

  return data.filter(r =>
    r.classification !== null &&
    (!filters.theme ||
      r.classification.theme === filters.theme) &&
    (!filters.brand || r.brand === filters.brand) &&
    (!filters.language ||
      r.language === filters.language) &&
    (
      !needle ||
      normalizeEvidence(r.review_text).includes(needle) ||
      normalizeEvidence(r.review_id).includes(needle)
    )
  );
}

export function repeatedIds(reviewId: string) {
  const source = sourceMap.get(reviewId);

  if (!source) return [];

  return snapshot.reviews
    .filter(r =>
      r.review_id !== reviewId &&
      normalizeEvidence(r.review_text) ===
        normalizeEvidence(source.review_text)
    )
    .map(r => r.review_id)
    .sort();
}
