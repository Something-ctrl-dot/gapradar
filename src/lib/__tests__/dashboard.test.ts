import { describe, it, expect } from "vitest";
import { filterData, calculateKPIs, getBrandComparison, getThemeDistribution, getSeverityDistribution, getMarketingInsights } from "../dashboard/metrics";
import { JoinedReview } from "../dashboard/types";

const mockData: JoinedReview[] = [
  { review_id: "1", brand: "A", product: "p1", review_text: "good", rating: 5, language: "en", classification: { review_id: "1", sentiment: "positive", type: "praise", theme: "taste", severity: null, confidence: 1, evidence_quote: "good", rationale: "ok" } },
  { review_id: "2", brand: "A", product: "p1", review_text: "bad", rating: 1, language: "hi", classification: { review_id: "2", sentiment: "negative", type: "complaint", theme: "price", severity: "severe", confidence: 1, evidence_quote: "bad", rationale: "ok" } },
  { review_id: "3", brand: "B", product: "p2", review_text: "ok", rating: 3, language: "en", classification: { review_id: "3", sentiment: "neutral", type: "wish", theme: "price", severity: "mild", confidence: 1, evidence_quote: "ok", rationale: "ok" } },
  { review_id: "4", brand: "B", product: "p2", review_text: "unclassified", rating: 4, language: "en", classification: null },
];

describe("Dashboard Metrics", () => {
  it("correctly filters data", () => {
    expect(filterData(mockData, { brand: "A" }).length).toBe(2);
    expect(filterData(mockData, { language: "en" }).length).toBe(3);
    expect(filterData(mockData, { sentiment: "positive" }).length).toBe(1);
    expect(filterData(mockData, { brand: "B", sentiment: "positive" }).length).toBe(0);
  });

  it("calculates KPIs with correct denominators", () => {
    const kpis = calculateKPIs(mockData);
    expect(kpis.total).toBe(4);
    expect(kpis.classified).toBe(3);
    expect(kpis.coverage).toBe(75);
    expect(kpis.avgRating).toBe(3.25);
    expect(kpis.posPercent).toBeCloseTo(33.33, 1);
    expect(kpis.unmetSignals).toBe(2);
  });

  it("returns null for percentages with zero denominators", () => {
    const kpis = calculateKPIs([mockData[3]]); // Only unclassified
    expect(kpis.total).toBe(1);
    expect(kpis.classified).toBe(0);
    expect(kpis.posPercent).toBeNull(); // Should not be 0
    expect(kpis.coverage).toBe(0);
  });

  it("calculates brand comparison with unequal sizes", () => {
    const comp = getBrandComparison(mockData);
    const brandA = comp.find(c => c.brand === "A")!;
    const brandB = comp.find(c => c.brand === "B")!;
    
    expect(brandA.classified).toBe(2);
    expect(brandA.compPercent).toBe(50);
    
    expect(brandB.classified).toBe(1);
    expect(brandB.compPercent).toBe(0);
  });

  it("aggregates themes and severities", () => {
    const themes = getThemeDistribution(mockData);
    expect(themes.find(t => t.theme === "price")?.count).toBe(2);
    
    const sevs = getSeverityDistribution(mockData);
    expect(sevs.find(s => s.severity === "severe")?.count).toBe(1);
    expect(sevs.find(s => s.severity === "mild")?.count).toBe(1);
  });

  it("reports ties when multiple brands share the highest complaint rate", () => {
    const tieData: JoinedReview[] = [
      ...Array(10).fill(0).map((_, i) => ({ 
        review_id: `A${i}`, brand: "A", product: "p1", review_text: "x", rating: 3, language: "en", 
        classification: { review_id: `A${i}`, sentiment: "negative" as const, type: "complaint" as const, theme: "taste" as const, severity: "mild" as const, confidence: 1, evidence_quote: "x", rationale: "ok" } 
      })),
      ...Array(10).fill(0).map((_, i) => ({ 
        review_id: `B${i}`, brand: "B", product: "p1", review_text: "y", rating: 3, language: "en", 
        classification: { review_id: `B${i}`, sentiment: "negative" as const, type: "complaint" as const, theme: "taste" as const, severity: "mild" as const, confidence: 1, evidence_quote: "y", rationale: "ok" } 
      })),
    ];
    const insights = getMarketingInsights(tieData);
    expect(insights.highestComplaintBrand).toContain("Tie: ");
    expect(insights.highestComplaintBrand).toContain("A");
    expect(insights.highestComplaintBrand).toContain("B");
  });

  it("calculates insights correctly", () => {
    const insights = getMarketingInsights(mockData);
    expect(insights.complaintTheme).toBe("price");
    expect(insights.wishTheme).toBe("price");
    expect(insights.highestComplaintBrand).toBe("Insufficient evidence");
  });
});
