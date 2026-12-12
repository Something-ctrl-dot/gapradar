import {
  calculateGapScores
} from "../gaps/scoring";

import type {
  JoinedReview
} from "../dashboard/types";

import type {
  BrandFit,
  Weights
} from "../gaps/types";

export function calculateDemoGap(
  theme: string,
  rows: JoinedReview[],
  targetBrand: string,
  brands: string[],
  weights: Weights,
  fit: BrandFit
) {
  const assessedFit = fit.rationale.trim()
    ? fit
    : { ...fit, commercial: null };

  return calculateGapScores(
    theme,
    rows,
    targetBrand,
    brands,
    weights,
    assessedFit
  );
}

export function demoEvidence(
  rows: JoinedReview[],
  theme: string
) {
  return rows.flatMap(r => {
    const c = r.classification;

    if (!c || c.theme !== theme) return [];

    return [{
      review_id: r.review_id,
      brand: r.brand,
      language: r.language,
      review_text: r.review_text,
      type: c.type,
      sentiment: c.sentiment,
      severity: c.severity,
      evidence_quote: c.evidence_quote
    }];
  });
}
