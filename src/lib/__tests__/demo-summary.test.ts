import { describe, it, expect } from "vitest";
import { getRecordedDashboardSummary, getRecordedGapSummary } from "../demo/summary";
import { DEFAULT_COMPETITOR_MINIMUM } from "../gaps/scoring";

describe("Recorded initial HTML summary data", () => {
  it("reconciles dashboard totals and coverage from the snapshot", () => {
    const { coverage, kpis } = getRecordedDashboardSummary();
    expect(coverage).toEqual({total:180, accepted:156, invalidSchema:12, invalidEvidence:12});
    expect(kpis.coverage).toBeCloseTo(86.6667, 3);
    expect(kpis.unmetSignals).toBe(93);
  });
  it("preserves per-brand denominators and unmet theme counts", () => {
    const { brands, themes } = getRecordedDashboardSummary();
    expect(brands.map(b => [b.classified,b.total])).toEqual([[43,60],[56,60],[57,60]]);
    expect(themes.slice(0,3)).toEqual([
      {theme:"availability",count:26}, {theme:"packaging",count:23}, {theme:"quantity",count:16}
    ]);
    expect(themes.reduce((n,t) => n+t.count,0)).toBe(93);
  });
  it("uses the current default threshold and weights for the unfiltered gap baseline", () => {
    const summary = getRecordedGapSummary();
    expect(summary.targetBrand).toBe("Sample Brand A");
    expect(summary.competitorMinimum).toBe(DEFAULT_COMPETITOR_MINIMUM);
    expect(summary.competitorMinimum).toBe(5);
    expect(summary.weights).toEqual({frequency:30,frustration:25,competitor:25,brandFit:20});
  });
  it("ranks only eligible evidence scores using the shared calculator", () => {
    const { results } = getRecordedGapSummary();
    expect(results).toHaveLength(8);
    const eligible = results.filter(g => g.evidenceScore !== null);
    expect(eligible.map(g => g.theme)).toEqual(["availability","packaging","quantity"]);
    expect(eligible[0].evidenceScore).toBeCloseTo(54.80606144,5);
    expect(eligible[1].evidenceScore).toBeCloseTo(53.30836156,5);
    expect(eligible[2].evidenceScore).toBeCloseTo(44.10125058,5);
    expect(eligible.every(g => g.confidence === "Limited sample support")).toBe(true);
  });
  it("never invents brand fit or a full opportunity score", () => {
    expect(getRecordedGapSummary().results.every(g => g.finalScore === null && g.fitScore === null && g.sampleSizes.brandFitAnswered === 0)).toBe(true);
  });
  it("withholds freshness and exposes the reason at minimum five", () => {
    const freshness = getRecordedGapSummary().results.find(g => g.theme === "freshness");
    expect(freshness?.evidenceScore).toBeNull();
    expect(freshness?.confidence).toBe("Insufficient evidence");
    expect(freshness?.suff.reasons).toContain("Sample Brand C has only 3 relevant reviews (needs >=5)");
  });
});
