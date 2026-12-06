import { JoinedReview } from "../dashboard/types";
import { Weights, BrandFit, ThemeGap } from "./types";

export const THEMES = ["taste", "price", "quantity", "packaging", "freshness", "nutrition", "ingredients", "availability", "texture", "convenience", "other"];

export function calculateFrequency(theme: string, reviews: JoinedReview[], brands: string[]) {
  let sum = 0;
  const brandDetails = brands.map(b => {
    const classified = reviews.filter(r => r.brand === b && r.classification);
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
  const unmet = reviews.filter(r => r.classification?.theme === theme && (r.classification?.type === 'complaint' || r.classification?.type === 'wish'));
  const sevMap = { mild: 33, moderate: 67, severe: 100 };
  let sum = 0;
  let validCount = 0;
  const counts = { mild: 0, moderate: 0, severe: 0, missing: 0 };

  for (const r of unmet) {
    const sev = r.classification?.severity;
    if (sev && sev in sevMap) {
      sum += sevMap[sev as keyof typeof sevMap];
      validCount++;
      counts[sev as keyof typeof sevMap]++;
    } else {
      counts.missing++;
    }
  }

  // If any required severity values are missing, return insufficient evidence
  if (validCount === 0 || counts.missing > 0) return { score: null, details: { counts, validCount } };
  return { score: sum / validCount, details: { counts, validCount } };
}

export function calculateCompetitorWeakness(theme: string, reviews: JoinedReview[], targetBrand: string, brands: string[]) {
  const comps = brands.filter(b => b !== targetBrand);
  
  const details = comps.map(c => {
    const compReviews = reviews.filter(r => r.brand === c && r.classification?.theme === theme);
    const u = compReviews.filter(r => r.classification?.type === 'complaint' || r.classification?.type === 'wish').length;
    const p = compReviews.filter(r => r.classification?.type === 'praise').length;
    const total = u + p;
    if (total < 3) return { brand: c, u, p, weakness: null, reason: "Insufficient evidence" };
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

export function checkSufficiency(theme: string, reviews: JoinedReview[], targetBrand: string, brands: string[]): { valid: boolean; reasons: string[] } {
  const reasons: string[] = [];
  
  for (const b of brands) {
    const classified = reviews.filter(r => r.brand === b && r.classification).length;
    if (classified < 10) reasons.push(`${b} has only ${classified} classified reviews (needs >=10)`);
  }

  const unmet = reviews.filter(r => r.classification?.theme === theme && (r.classification?.type === 'complaint' || r.classification?.type === 'wish'));
  if (unmet.length < 3) reasons.push(`Theme "${theme}" has only ${unmet.length} unmet reviews across all brands (needs >=3)`);

  const missingSev = unmet.filter(r => !r.classification?.severity).length;
  if (missingSev > 0) reasons.push(`Theme "${theme}" has ${missingSev} unmet reviews missing severity`);

  const comps = brands.filter(b => b !== targetBrand);
  for (const c of comps) {
    const compRelevant = reviews.filter(r => r.brand === c && r.classification?.theme === theme && (r.classification?.type === 'complaint' || r.classification?.type === 'wish' || r.classification?.type === 'praise')).length;
    if (compRelevant < 3) reasons.push(`${c} has only ${compRelevant} relevant reviews for this theme (needs >=3)`);
  }

  return { valid: reasons.length === 0, reasons };
}

export function getPriority(score: number | null) {
  if (score === null) return "Unranked";
  if (score >= 75) return "High";
  if (score >= 50) return "Moderate";
  return "Low";
}

export function calculateGapScores(theme: string, reviews: JoinedReview[], targetBrand: string, brands: string[], weights: Weights, fit: BrandFit): ThemeGap {
  const freq = calculateFrequency(theme, reviews, brands);
  const frust = calculateFrustration(theme, reviews);
  const comp = calculateCompetitorWeakness(theme, reviews, targetBrand, brands);
  const fitScore = calculateBrandFitScore(fit);
  const suff = checkSufficiency(theme, reviews, targetBrand, brands);

  let finalScore = null;
  const weightSum = weights.frequency + weights.frustration + weights.competitor + weights.brandFit;
  
  if (suff.valid && freq.score !== null && frust.score !== null && comp.score !== null && fitScore !== null && weightSum === 100) {
    finalScore = (freq.score * weights.frequency + frust.score * weights.frustration + comp.score * weights.competitor + fitScore * weights.brandFit) / 100;
  }

  return { theme, freq, frust, comp, fitScore, suff, finalScore, priority: getPriority(finalScore) };
}
