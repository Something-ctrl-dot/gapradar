import { CLASSIFICATION_SCHEMA } from "../ai/schema";
import type { JoinedReview } from "./types";
import { textQuality } from "../text-quality";

export function validClassification(row: JoinedReview) {
  const parsed = CLASSIFICATION_SCHEMA.safeParse(row.classification);
  return parsed.success && parsed.data.review_id === row.review_id;
}
export function prepareDashboardData(rows: JoinedReview[]) {
  return rows.map(row => validClassification(row) ? row : { ...row, classification: null });
}
export function dashboardQuality(rows: JoinedReview[]) {
  const processed = rows.filter(r => r.classification !== null).length;
  const valid = rows.filter(validClassification).length;
  return { total: rows.length, processed, valid, invalid: processed - valid, ...textQuality(rows) };
}
export function evidenceText(row: JoinedReview) {
  const quote = row.classification?.evidence_quote?.trim();
  if (!quote || !row.review_text.includes(quote)) return "No verified excerpt";
  return quote;
}
