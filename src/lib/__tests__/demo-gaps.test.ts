import { describe, it, expect } from "vitest";

import { getDemoDashboard } from "../demo/dashboard";
import { calculateDemoGap, demoEvidence } from "../demo/gaps";

const { data } = getDemoDashboard();

const brands = [...new Set(data.map(r => r.brand))].sort();

const weights = {
  frequency: 30,
  frustration: 25,
  competitor: 25,
  brandFit: 20
};

const fit = {
  needs: true,
  positioning: true,
  operations: true,
  commercial: true,
  rationale: "Hypothetical fit; validate feasibility and costs."
};

const score = (
  theme: string,
  assessment = fit
) => calculateDemoGap(
  theme, data, brands[0], brands, weights, assessment
);

describe("Recorded demonstration gap scoring", () => {
  it("recalculates historical freshness opportunity", () => {
    const result = score("freshness");
    expect(result.finalScore).toBeCloseTo(49.9126984, 5);
    expect(result.priority).toBe("Low");
  });

  it("recalculates packaging opportunity", () => {
    const result = score("packaging");
    expect(result.finalScore).toBeCloseTo(62.6466893, 5);
    expect(result.priority).toBe("Moderate");
  });

  it("requires a nonblank rationale", () => {
    expect(score("freshness", {
      ...fit,
      rationale: "   "
    }).finalScore).toBeNull();
  });

  it("requires all four brand-fit decisions", () => {
    const result = calculateDemoGap(
      "freshness", data, brands[0], brands, weights,
      { ...fit, operations: null }
    );

    expect(result.finalScore).toBeNull();
  });

  it("rejects insufficient language-specific evidence", () => {
    const result = calculateDemoGap(
      "freshness",
      data.filter(r => r.language === "en"),
      brands[0], brands, weights, fit
    );

    expect(result.suff.valid).toBe(false);
    expect(result.finalScore).toBeNull();
  });

  it("rejects weights that do not total 100", () => {
    const result = calculateDemoGap(
      "freshness", data, brands[0], brands,
      { ...weights, frequency: 31 },
      fit
    );

    expect(result.finalScore).toBeNull();
  });

  it("links real recorded excerpts and contrary evidence", () => {
    const records = demoEvidence(data, "freshness");

    expect(records.filter(
      r => r.type === "complaint" || r.type === "wish"
    )).toHaveLength(9);

    expect(records.some(r => r.type === "praise"))
      .toBe(true);

    expect(records.every(
      r => r.review_text.includes(r.evidence_quote.trim())
    )).toBe(true);
  });
});


it("withholds historical freshness at minimum five but preserves legacy score at three", () => {
  const strict = calculateDemoGap("freshness", data, brands[0], brands, weights, fit, 5);
  expect(strict.finalScore).toBeNull();
  expect(strict.evidenceScore).toBeNull();
  expect(strict.sampleSizes.competitors).toEqual([{brand:brands[1],n:9},{brand:brands[2],n:3}]);
  expect(score("freshness").finalScore).toBeCloseTo(49.9126984,5);
});
