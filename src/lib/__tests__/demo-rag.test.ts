import { describe, it, expect } from "vitest";

import {
  getRecordedSearches,
  searchDemoEvidence,
  repeatedIds
} from "../demo/rag";

const searches = getRecordedSearches();

describe("Public evidence demonstration", () => {
  it("preserves five actual recorded searches", () => {
    expect(searches).toHaveLength(5);
    expect(searches.every(
      s => s.results.length === 5
    )).toBe(true);
  });

  it("preserves 25 eligible hits and 18 unique IDs", () => {
    const hits = searches.flatMap(s => s.results);
    expect(hits).toHaveLength(25);
    expect(hits.every(r=>r.publicEligible)).toBe(true);
    expect(new Set(hits.map(r=>r.review_id)).size)
      .toBe(18);
  });

  it("preserves actual top-ranked evidence", () => {
    expect(searches.map(s=>s.results[0].review_id))
      .toEqual([
        "GR-070","GR-097","GR-110","GR-147","GR-150"
      ]);

    expect(searches[2].results[0].similarity)
      .toBeCloseTo(0.80256378688869, 10);
  });

  it("searches only validated historical records", () => {
    expect(searchDemoEvidence("")).toHaveLength(156);
    expect(searchDemoEvidence("GR-001")).toHaveLength(0);
  });

  it("supports case-insensitive keyword search", () => {
    expect(searchDemoEvidence("ZIP LOCK")
      .map(r=>r.review_id))
      .toEqual([
        "GR-042","GR-072","GR-112","GR-135","GR-175"
      ]);
  });

  it("supports Hindi and English filters", () => {
    expect(searchDemoEvidence("", {language:"hi"}))
      .toHaveLength(57);

    expect(searchDemoEvidence("", {language:"en"}))
      .toHaveLength(44);
  });

  it("combines filters and handles no matches", () => {
    expect(searchDemoEvidence("", {
      brand:"Sample Brand A",
      theme:"freshness"
    }).every(r =>
      r.brand === "Sample Brand A" &&
      r.classification?.theme === "freshness"
    )).toBe(true);

    expect(searchDemoEvidence("GR-NOT-FOUND"))
      .toHaveLength(0);
  });

  it("retains exact repeated-text references", () => {
    expect(repeatedIds("GR-072")).toContain("GR-002");
    expect(repeatedIds("GR-022")).toContain("GR-092");
  });
});
