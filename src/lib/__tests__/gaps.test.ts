import { describe, it, expect } from "vitest";
import { calculateFrequency, calculateFrustration, calculateCompetitorWeakness, checkSufficiency, calculateGapScores, calculateGapAssessment, savedCompetitorMinimum, validCompetitorMinimum } from "../gaps/scoring";
import { JoinedReview } from "../dashboard/types";
import { ClassificationResult } from "../ai/schema";

const r = (id: string, brand: string, type: "complaint"|"praise"|"wish"|"question", theme: ClassificationResult['theme'], sev: "mild"|"moderate"|"severe"|null = null): JoinedReview => {
  // Auto-assign severity for complaint/wish so they pass CLASSIFICATION_SCHEMA validation
  const effectiveSev = (type === "complaint" || type === "wish") && sev === null ? "moderate" : sev;
  return {
    review_id: id, brand, product: "p", review_text: "x", rating: 5, language: "en",
    classification: { review_id: id, sentiment: type === "praise" ? "positive" : "negative", type, theme, severity: effectiveSev, confidence: 1, evidence_quote: "x", rationale: "x" }
  };
};

describe("Gap Finder Scoring", () => {
  it("calculates frequency accurately", () => {
    const mock = [
      ...Array(10).fill(0).map((_, i) => r(`A${i}`, "A", "praise", "taste")),
      ...Array(10).fill(0).map((_, i) => r(`B${i}`, "B", "praise", "taste")),
      ...Array(10).fill(0).map((_, i) => r(`C${i}`, "C", "praise", "taste")),
      r("A1", "A", "complaint", "taste"), r("A2", "A", "complaint", "taste"),
    ];
    const res = calculateFrequency("taste", mock, ["A", "B", "C"]);
    expect(res.score).toBeCloseTo(5.55, 1); // A: 2/12=16.67%, avg over 3 = 5.55%
  });

  it("calculates frustration accurately (33, 67, 100)", () => {
    const mock = [
      r("A1", "A", "complaint", "taste", "mild"),
      r("A2", "A", "complaint", "taste", "moderate"),
      r("A3", "A", "wish", "taste", "severe"),
    ];
    const res = calculateFrustration("taste", mock);
    expect(res.score).toBeCloseTo(66.67, 1);
  });

  it("excludes invalid-severity records from frustration (filters through getValidData)", () => {
    // Complaints with null severity fail CLASSIFICATION_SCHEMA → excluded
    const mock: JoinedReview[] = [
      { review_id: "A1", brand: "A", product: "p", review_text: "x", rating: 5, language: "en",
        classification: { review_id: "A1", sentiment: "negative", type: "complaint", theme: "taste", severity: "mild", confidence: 1, evidence_quote: "x", rationale: "x" } },
      { review_id: "A2", brand: "A", product: "p", review_text: "x", rating: 5, language: "en",
        classification: { review_id: "A2", sentiment: "negative", type: "complaint", theme: "taste", severity: null as unknown as "mild", confidence: 1, evidence_quote: "x", rationale: "x" } },
    ];
    const res = calculateFrustration("taste", mock);
    // Only A1 is valid → frustration = 33
    expect(res.score).toBe(33);
    expect(res.details.validCount).toBe(1);
  });

  it("returns null for competitor weakness if any competitor has < 3 reviews", () => {
    const mock = [
      r("A1", "A", "complaint", "price"),
      r("B1", "B", "praise", "price"), r("B2", "B", "praise", "price"), r("B3", "B", "praise", "price"),
      r("C1", "C", "praise", "price")
    ];
    const res = calculateCompetitorWeakness("price", mock, "A", ["A", "B", "C"]);
    expect(res.score).toBeNull();
    expect(res.details.find(d => d.brand === "C")?.reason).toBe("Insufficient evidence");
  });

  it("returns null for final score if competitor weakness is null", () => {
    const mock = [
      ...Array(10).fill(0).map((_, i) => r(`A${i}`, "A", "praise", "price")),
      ...Array(10).fill(0).map((_, i) => r(`B${i}`, "B", "praise", "price")),
      ...Array(10).fill(0).map((_, i) => r(`C${i}`, "C", "praise", "price")),
      ...Array(4).fill(0).map((_, i) => r(`A_un${i}`, "A", "complaint", "price")),
      r("B1", "B", "praise", "price"),
    ];
    const filteredMock = mock.filter(r => r.brand !== "C" || r.review_id === "C0" || r.review_id === "C1");
    const fit = { needs: true, positioning: true, operations: true, commercial: true, rationale: "" };
    const weights = { frequency: 30, frustration: 25, competitor: 25, brandFit: 20 };
    const res = calculateGapScores("price", filteredMock, "A", ["A", "B", "C"], weights, fit);

    expect(res.suff.valid).toBe(false);
    expect(res.finalScore).toBeNull();
    expect(res.priority).toBe("Unranked");
    // Note: sufficiency now says "valid classified reviews" / "valid unmet reviews"
    const reasonsStr = res.suff.reasons.join(" ");
    expect(reasonsStr).toMatch(/C has only 2 valid classified reviews/);
    expect(reasonsStr).toMatch(/C has only 2 relevant reviews/);
  });

  it("properly weights the brand fit score (5 points per criterion)", () => {
    const mock = [
      ...Array(10).fill(0).map((_, i) => r(`A${i}`, "A", "praise", "price")),
      ...Array(10).fill(0).map((_, i) => r(`B${i}`, "B", "praise", "price")),
      ...Array(10).fill(0).map((_, i) => r(`C${i}`, "C", "praise", "price")),
      ...Array(4).fill(0).map((_, i) => r(`A_un${i}`, "A", "complaint", "price")),
      r("B_un", "B", "complaint", "price"), r("C_un", "C", "complaint", "price"),
    ];
    const weights = { frequency: 30, frustration: 25, competitor: 25, brandFit: 20 };
    const fit100 = { needs: true, positioning: true, operations: true, commercial: true, rationale: "" };
    const fit75 = { needs: true, positioning: true, operations: true, commercial: false, rationale: "" };
    const fit0 = { needs: false, positioning: false, operations: false, commercial: false, rationale: "" };
    const res100 = calculateGapScores("price", mock, "A", ["A", "B", "C"], weights, fit100);
    const res75 = calculateGapScores("price", mock, "A", ["A", "B", "C"], weights, fit75);
    const res0 = calculateGapScores("price", mock, "A", ["A", "B", "C"], weights, fit0);
    expect(res100.finalScore! - res75.finalScore!).toBeCloseTo(5, 1);
    expect(res100.finalScore! - res0.finalScore!).toBeCloseTo(20, 1);
  });

  it("handles sufficiency rules correctly", () => {
    const mock = [
      ...Array(10).fill(0).map((_, i) => r(`A${i}`, "A", "praise", "taste")),
      ...Array(10).fill(0).map((_, i) => r(`B${i}`, "B", "praise", "taste")),
      ...Array(10).fill(0).map((_, i) => r(`C${i}`, "C", "praise", "taste")),
    ];
    const suff = checkSufficiency("taste", mock, "A", ["A", "B", "C"]);
    expect(suff.valid).toBe(false);
    // Note: now says "valid unmet reviews" not "unmet reviews"
    expect(suff.reasons[0]).toMatch(/Theme "taste" has only 0 valid unmet reviews/);
  });
});


describe("Gap evidence support and thresholds", () => {
  const brands = ["A", "B", "C"];
  const weights = {frequency:30,frustration:25,competitor:25,brandFit:20};
  const fit = {needs:true,positioning:true,operations:true,commercial:true,rationale:"Fixture"};
  const empty = {needs:null,positioning:null,operations:null,commercial:null,rationale:""};
  const rows = brands.flatMap(brand => Array.from({length:20}, (_, i) =>
    r(`${brand}${i}`, brand, i < 3 ? "complaint" : "praise", i < 5 ? "price" : "taste")));
  const assess = (minimum=5) => calculateGapAssessment("price", rows, "A", brands, weights, fit, minimum);
  it("uses default five and accepts the exact threshold", () => {
    const g = calculateGapAssessment("price", rows, "A", brands, weights, fit);
    expect(g.competitorMinimum).toBe(5); expect(g.suff.valid).toBe(true);
    expect(g.sampleSizes.competitors).toEqual([{brand:"B",n:5},{brand:"C",n:5}]);
  });
  it("withholds both scores when either competitor fails the selected minimum", () => {
    const g=assess(6); expect(g.finalScore).toBeNull(); expect(g.evidenceScore).toBeNull();
    expect(g.confidence).toBe("Insufficient evidence"); expect(g.suff.reasons.join(" ")).toContain("needs >=6");
  });
  it("keeps full scoring math identical for eligible legacy and new reports", () => {
    expect(assess().finalScore).toBe(calculateGapScores("price", rows, "A", brands, weights, fit).finalScore);
    expect(assess().finalScore).toBeCloseTo((15*30+67*25+60*25+100*20)/100);
  });
  it("normalizes evidence weights and scores before brand fit is entered", () => {
    const g=calculateGapAssessment("price", rows,"A",brands,weights,empty);
    expect(g.finalScore).toBeNull(); expect(g.evidenceScore).toBeCloseTo((15*30+67*25+60*25)/80);
    expect(g.evidenceScore).toBe(assess().evidenceScore);
  });
  it("uses custom evidence weight denominator", () => {
    const g=calculateGapAssessment("price",rows,"A",brands,{frequency:10,frustration:20,competitor:30,brandFit:40},fit);
    expect(g.evidenceScore).toBeCloseTo((15*10+67*20+60*30)/60);
  });
  it("withholds evidence-only score for all-brand-fit weights", () => {
    const g=calculateGapAssessment("price",rows,"A",brands,{frequency:0,frustration:0,competitor:0,brandFit:100},fit);
    expect(g.evidenceScore).toBeNull(); expect(g.finalScore).toBe(100);
  });
  it("withholds evidence score for invalid weights", () => {
    expect(calculateGapAssessment("price",rows,"A",brands,{...weights,frequency:31},fit).evidenceScore).toBeNull();
  });
  it("reports actual factor denominators and human decisions", () => {
    const g=assess(); expect(g.sampleSizes.frequency).toBe(60); expect(g.sampleSizes.frustration).toBe(9);
    expect(g.sampleSizes.brandFitAnswered).toBe(4); expect(g.confidence).toBe("Limited sample support");
  });
  it("reports stronger support only with higher observation counts", () => {
    const strong=brands.flatMap(b=>Array.from({length:20},(_,i)=>r(`${b}${i}`,b,i<10?"complaint":"praise","price")));
    expect(calculateGapAssessment("price",strong,"A",brands,weights,fit).confidence).toBe("Stronger sample support");
  });
  it("rejects invalid minimum values", () => {
    for(const n of [2,61,3.5,NaN,"5"]) expect(validCompetitorMinimum(n)).toBe(false);
    expect(()=>assess(2)).toThrow("Invalid competitor minimum");
  });
  it("retains legacy saved thresholds and restores new saved thresholds", () => {
    expect(savedCompetitorMinimum([{theme:"price"}])).toBe(3);
    expect(savedCompetitorMinimum([{competitorMinimum:5},{competitorMinimum:5}])).toBe(5);
  });
  it("rejects inconsistent saved thresholds rather than silently lowering them", () => {
    expect(()=>savedCompetitorMinimum([{competitorMinimum:5},{}])).toThrow();
    expect(()=>savedCompetitorMinimum([{competitorMinimum:2}])).toThrow();
  });
});
