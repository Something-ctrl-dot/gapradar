import { JoinedReview } from "../dashboard/types";
import { Weights, BrandFit, ThemeGap } from "./types";
import { CLASSIFICATION_SCHEMA } from "../ai/schema";

export const LEGACY_COMPETITOR_MINIMUM = 3;
export const DEFAULT_COMPETITOR_MINIMUM = 5;
export const MAX_COMPETITOR_MINIMUM = 60;

export function validCompetitorMinimum(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) &&
    value >= LEGACY_COMPETITOR_MINIMUM && value <= MAX_COMPETITOR_MINIMUM;
}

export function savedCompetitorMinimum(results: unknown): number {
  if (!Array.isArray(results)) throw new Error("Invalid saved gap results");
  const values = results.map(r => r?.competitorMinimum);
  if (values.every(v => v === undefined)) return LEGACY_COMPETITOR_MINIMUM;
  const minimum = values[0];
  if (!validCompetitorMinimum(minimum) || values.some(v => v !== minimum)) {
    throw new Error("Invalid or inconsistent saved competitor minimum");
  }
  return minimum;
}

export const THEMES = ["taste", "price", "quantity", "packaging", "freshness", "nutrition", "ingredients", "availability", "texture", "convenience", "other"];

function isValid(c: unknown): boolean {
  if (!c) return false;
  return CLASSIFICATION_SCHEMA.safeParse(c).success;
}

export function getValidData(reviews: JoinedReview[]): JoinedReview[] {
  return reviews.filter(r => isValid(r.classification));
}

export function calculateFrequency(theme: string, reviews: JoinedReview[], brands: string[]) {
  const valid = getValidData(reviews);
  let sum = 0;
  const brandDetails = brands.map(b => {
    const classified = valid.filter(r => r.brand === b);
    const unmet = classified.filter(r => r.classification?.theme === theme && (r.classification?.type === 'complaint' || r.classification?.type === 'wish'));
    if (classified.length === 0) return { brand: b, unmet: 0, classified: 0, freq: null };
    const freq = (unmet.length / classified.length) * 100;
    sum += freq;
    return { brand: b, unmet: unmet.length, classified: classified.length, freq };
  });
  if (brandDetails.some(d => d.freq === null)) return { score: null, details: brandDetails };
  return { score: sum / brands.length, details: brandDetails };
}

export function calculateFrustration(theme: string, reviews: JoinedReview[]) {
  const valid = getValidData(reviews);
  const unmet = valid.filter(r => r.classification?.theme === theme && (r.classification?.type === 'complaint' || r.classification?.type === 'wish'));
  const sevMap = { mild: 33, moderate: 67, severe: 100 };
  let sum = 0;
  let validCount = 0;
  const counts = { mild: 0, moderate: 0, severe: 0, missing: 0 };
  for (const r of unmet) {
    const sev = r.classification?.severity;
    if (sev && sev in sevMap) { sum += sevMap[sev as keyof typeof sevMap]; validCount++; counts[sev as keyof typeof sevMap]++; }
    else counts.missing++;
  }
  if (validCount === 0 || counts.missing > 0) return { score: null, details: { counts, validCount } };
  return { score: sum / validCount, details: { counts, validCount } };
}

export function calculateCompetitorWeakness(theme: string, reviews: JoinedReview[], targetBrand: string, brands: string[], competitorMinimum = LEGACY_COMPETITOR_MINIMUM) {
  if (!validCompetitorMinimum(competitorMinimum)) throw new Error("Invalid competitor minimum");
  const valid = getValidData(reviews);
  const comps = brands.filter(b => b !== targetBrand);
  const details = comps.map(c => {
    const compReviews = valid.filter(r => r.brand === c && r.classification?.theme === theme);
    const u = compReviews.filter(r => r.classification?.type === 'complaint' || r.classification?.type === 'wish').length;
    const p = compReviews.filter(r => r.classification?.type === 'praise').length;
    const total = u + p;
    if (total < competitorMinimum) return { brand: c, u, p, weakness: null, reason: "Insufficient evidence" };
    return { brand: c, u, p, weakness: (u / total) * 100 };
  });
  if (details.some(d => d.weakness === null)) return { score: null, details };
  return { score: details.reduce((s, d) => s + (d.weakness || 0), 0) / comps.length, details };
}

export function calculateBrandFitScore(fit: BrandFit): number | null {
  if (fit.needs === null || fit.positioning === null || fit.operations === null || fit.commercial === null) return null;
  let score = 0;
  if (fit.needs) score += 25;
  if (fit.positioning) score += 25;
  if (fit.operations) score += 25;
  if (fit.commercial) score += 25;
  return score;
}

export function checkSufficiency(theme: string, reviews: JoinedReview[], targetBrand: string, brands: string[], competitorMinimum = LEGACY_COMPETITOR_MINIMUM): { valid: boolean; reasons: string[] } {
  if (!validCompetitorMinimum(competitorMinimum)) throw new Error("Invalid competitor minimum");
  const valid = getValidData(reviews);
  const reasons: string[] = [];
  for (const b of brands) {
    const classified = valid.filter(r => r.brand === b).length;
    if (classified < 10) reasons.push(`${b} has only ${classified} valid classified reviews (needs >=10)`);
  }
  const unmet = valid.filter(r => r.classification?.theme === theme && (r.classification?.type === 'complaint' || r.classification?.type === 'wish'));
  if (unmet.length < 3) reasons.push(`Theme "${theme}" has only ${unmet.length} valid unmet reviews (needs >=3)`);
  const missingSev = unmet.filter(r => !r.classification?.severity).length;
  if (missingSev > 0) reasons.push(`${missingSev} reviews missing severity`);
  const comps = brands.filter(b => b !== targetBrand);
  for (const c of comps) {
    const compRelevant = valid.filter(r => r.brand === c && r.classification?.theme === theme && ['complaint', 'wish', 'praise'].includes(r.classification?.type || '')).length;
    if (compRelevant < competitorMinimum) reasons.push(`${c} has only ${compRelevant} relevant reviews (needs >=${competitorMinimum})`);
  }
  return { valid: reasons.length === 0, reasons };
}

export function getPriority(score: number | null) {
  if (score === null) return "Unranked";
  if (score >= 75) return "High";
  if (score >= 50) return "Moderate";
  return "Low";
}

export function calculateGapScores(theme: string, reviews: JoinedReview[], targetBrand: string, brands: string[], weights: Weights, fit: BrandFit, competitorMinimum = LEGACY_COMPETITOR_MINIMUM): ThemeGap {
  const freq = calculateFrequency(theme, reviews, brands);
  const frust = calculateFrustration(theme, reviews);
  const comp = calculateCompetitorWeakness(theme, reviews, targetBrand, brands, competitorMinimum);
  const fitScore = calculateBrandFitScore(fit);
  const suff = checkSufficiency(theme, reviews, targetBrand, brands, competitorMinimum);
  const weightSum = weights.frequency + weights.frustration + weights.competitor + weights.brandFit;
  let finalScore = null;
  if (suff.valid && freq.score !== null && frust.score !== null && comp.score !== null && fitScore !== null && weightSum === 100 && Object.values(weights).every(w => Number.isInteger(w) && w >= 0 && w <= 100)) {
    finalScore = (freq.score * weights.frequency + frust.score * weights.frustration + comp.score * weights.competitor + fitScore * weights.brandFit) / 100;
  }
  return { theme, freq, frust, comp, fitScore, suff, finalScore, priority: getPriority(finalScore) };
}

// Keep the legacy result shape intact for saved agent fingerprints.
export function calculateGapAssessment(
  theme: string, reviews: JoinedReview[], targetBrand: string,
  brands: string[], weights: Weights, fit: BrandFit,
  competitorMinimum = DEFAULT_COMPETITOR_MINIMUM
) {
  const gap = calculateGapScores(theme, reviews, targetBrand, brands, weights, fit, competitorMinimum);
  const evidenceWeight = weights.frequency + weights.frustration + weights.competitor;
  const weightsValid = evidenceWeight + weights.brandFit === 100 &&
    Object.values(weights).every(w => Number.isInteger(w) && w >= 0 && w <= 100);
  const {freq, frust, comp} = gap;
  const evidenceScore = gap.suff.valid && weightsValid && evidenceWeight > 0 &&
    freq.score !== null && frust.score !== null && comp.score !== null
    ? (freq.score * weights.frequency + frust.score * weights.frustration + comp.score * weights.competitor) / evidenceWeight
    : null;
  const sampleSizes = {
    frequency: freq.details.reduce((sum, d) => sum + d.classified, 0),
    frustration: frust.details.validCount,
    competitors: comp.details.map(d => ({brand: d.brand, n: d.u + d.p})),
    brandFitAnswered: [fit.needs, fit.positioning, fit.operations, fit.commercial].filter(v => v !== null).length,
  };
  // Descriptive evidence sufficiency only; not a statistical confidence estimate.
  // A higher threshold (10 per competitor, 10 unmet, 20 classified per brand)
  // distinguishes stronger support within this synthetic sample.
  const confidence = !gap.suff.valid ? "Insufficient evidence" :
    !weightsValid || evidenceWeight === 0 ? "Evidence score unavailable" :
    sampleSizes.frustration >= 10 &&
    sampleSizes.competitors.every(d => d.n >= Math.max(10, competitorMinimum)) &&
    freq.details.every(d => d.classified >= 20)
      ? "Stronger sample support" : "Limited sample support";
  return {...gap, competitorMinimum, evidenceScore, sampleSizes, confidence};
}
