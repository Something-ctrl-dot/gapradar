import { getDemoDashboard, demoCoverage } from "./dashboard";
import { calculateDemoGap } from "./gaps";
import { calculateKPIs, getBrandComparison, getThemeDistribution } from "../dashboard/metrics";
import { DEFAULT_COMPETITOR_MINIMUM } from "../gaps/scoring";
import type { BrandFit, Weights } from "../gaps/types";

// Both summaries use only the public, validated synthetic snapshot.
export function getRecordedDashboardSummary() {
  const { data } = getDemoDashboard();
  return {
    coverage: demoCoverage(data),
    kpis: calculateKPIs(data),
    brands: getBrandComparison(data),
    themes: getThemeDistribution(data),
  };
}

export function getRecordedGapSummary() {
  const { data } = getDemoDashboard();
  const brands = [...new Set(data.map(r => r.brand))].sort();
  const targetBrand = brands[0];
  const weights: Weights = { frequency: 30, frustration: 25, competitor: 25, brandFit: 20 };
  const fit: BrandFit = { needs: null, positioning: null, operations: null, commercial: null, rationale: "" };
  const competitorMinimum = DEFAULT_COMPETITOR_MINIMUM;
  const themes = getThemeDistribution(data).map(t => t.theme);
  const results = themes.map(theme => calculateDemoGap(
    theme, data, targetBrand, brands, weights, fit, competitorMinimum
  )).sort((a, b) => (b.evidenceScore ?? -1) - (a.evidenceScore ?? -1));
  return { targetBrand, weights, competitorMinimum, coverage: demoCoverage(data), results };
}
