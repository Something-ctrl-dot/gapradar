import { describe, expect, it } from "vitest";
import { collectFixture, fixtureBatch } from "../competitors/collection";
import { buildCompetitorDashboard, displayValue, evidenceId, getCompetitorDashboard, money } from "../competitors/dashboard";

describe("Competitor Watch dashboard data", () => {
  it("uses only canonical synthetic snapshots and reconciles counts", () => {
    const d = getCompetitorDashboard();
    expect(d.provenance).toBe("SYNTHETIC_TEST_DATA");
    expect(d.runs).toHaveLength(2);
    expect(d.products).toHaveLength(3);
    expect(d.changes.counts).toEqual({ changes: 4, knowledgeChanges: 1, coverageChanges: 0 });
  });
  it("uses exact calculated observations and preserves unknown weights", () => {
    const d = getCompetitorDashboard();
    const protein = d.products.find(p => p.id === "sample-protein-bar-60g");
    expect(protein?.observations.map(o => o.price?.sellingPricePaise)).toEqual([12000, 9900]);
    expect(protein?.observations.map(o => o.price?.pricePer100gPaise)).toEqual([20000, 16500]);
    expect(d.products.find(p => p.id === "sample-millet-snack")?.observations[1].price?.pricePer100gPaise).toBeNull();
  });
  it("does not enable candidate brand collection", () => {
    const d = getCompetitorDashboard();
    expect(d.sources).toHaveLength(5);
    expect(d.sources.every(s => !s.automaticCollectionEnabled)).toBe(true);
  });
  it("resolves all non-null event references to unique evidence anchors", () => {
    const d = getCompetitorDashboard();
    const refs = new Map(d.runs.flatMap(r => [...r.prices.map(p => [evidenceId(r.runId, "product", p.productId), p.evidenceReference] as const), ...r.documents.map(x => [evidenceId(r.runId, "document", x.documentId), x.evidenceReference] as const)]));
    expect(refs.size).toBe(8);
    for (const e of d.changes.events) {
      expect(refs.get(evidenceId(e.previousRunId, e.entityType, e.entityId))).toBe(e.previousEvidence);
      expect(refs.get(evidenceId(e.currentRunId, e.entityType, e.entityId))).toBe(e.currentEvidence);
    }
  });
  it("supports empty history without fabricated prices or changes", () => {
    const d = buildCompetitorDashboard([]);
    expect(d.products).toEqual([]);
    expect(d.changes.events).toEqual([]);
  });
  it("deduplicates and sorts verified history", () => {
    const a = collectFixture(fixtureBatch(1)), b = collectFixture(fixtureBatch(2));
    expect(buildCompetitorDashboard([b, a, b])).toEqual(getCompetitorDashboard());
  });
  it("does not treat missing records or unknown stock as zero or stockouts", () => {
    expect(money(null)).toBe("Not recorded");
    expect(displayValue("availability", "unknown")).toBe("Unknown");
    expect(displayValue("promotion", null)).toBe("No recorded offer");
    const b = fixtureBatch(2);
    const d = buildCompetitorDashboard([collectFixture(fixtureBatch(1)), collectFixture({ ...b, prices: [], documents: b.documents })]);
    expect(d.products.every(p => p.observations[1].price === null)).toBe(true);
  });
  it("rejects tampered fixture hashes before presentation", () => {
    const a = collectFixture(fixtureBatch(1));
    expect(() => buildCompetitorDashboard([{ ...a, contentHash: "0".repeat(64) }])).toThrow(/integrity/);
  });
});
