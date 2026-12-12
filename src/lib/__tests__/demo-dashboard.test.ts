import { describe, it, expect } from "vitest";

import {
  getDemoDashboard,
  demoCoverage,
  demoStatus
} from "../demo/dashboard";

import {
  calculateKPIs,
  filterData,
  getBrandComparison
} from "../dashboard/metrics";

import {
  prepareDashboardData
} from "../dashboard/quality";

const { runs, data } = getDemoDashboard();

describe("Recorded public dashboard", () => {
  it("loads all historical source records", () => {
    expect(data).toHaveLength(180);
    expect(new Set(data.map(r=>r.review_id)).size)
      .toBe(180);
    expect(runs).toHaveLength(1);
  });

  it("reconciles schema and evidence exclusions", () => {
    expect(demoCoverage(data)).toEqual({
      total: 180,
      accepted: 156,
      invalidSchema: 12,
      invalidEvidence: 12
    });
  });

  it("keeps only accepted classifications", () => {
    expect(data.filter(r=>r.classification))
      .toHaveLength(156);

    expect(data.filter(r=>!r.classification))
      .toHaveLength(24);
  });

  it("works with the existing dashboard validator", () => {
    expect(
      prepareDashboardData(data)
        .filter(r=>r.classification)
    ).toHaveLength(156);
  });

  it("calculates coverage and unmet needs", () => {
    const kpis = calculateKPIs(data);

    expect(kpis.coverage).toBeCloseTo(86.6667, 3);
    expect(kpis.unmetSignals).toBe(93);
  });

  it("preserves unequal brand coverage", () => {
    const brands = getBrandComparison(data);

    expect(brands.map(b=>b.classified))
      .toEqual([43,56,57]);

    expect(brands.map(b=>b.total))
      .toEqual([60,60,60]);
  });

  it("supports language filtering", () => {
    const english = filterData(data, {
      language: "en"
    });

    expect(demoCoverage(english)).toEqual({
      total: 60,
      accepted: 44,
      invalidSchema: 6,
      invalidEvidence: 10
    });
  });

  it("preserves specific exclusion reasons", () => {
    expect(demoStatus("GR-001")).toBe("invalid-evidence");
    expect(demoStatus("GR-003")).toBe("invalid-schema");
    expect(demoStatus("GR-062")).toBe("validated");
    expect(demoStatus("UNKNOWN")).toBe("unknown");
  });
});
