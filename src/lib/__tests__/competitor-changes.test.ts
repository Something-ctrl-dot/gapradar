import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { collectFixture, fixtureBatch, type CollectionRun, type FixtureBatch } from "../competitors/collection";
import { detectCompetitorChanges } from "../competitors/change-detection";
const first = () => collectFixture(fixtureBatch(1));
const second = () => collectFixture(fixtureBatch(2));
const report = () => detectCompetitorChanges([first(), second()]);
const changed = (fields: Partial<FixtureBatch["prices"][number]>) => {
  const batch = fixtureBatch(2);
  return collectFixture({ ...batch, prices: [{ ...batch.prices[0], ...fields }] });
};
const resign = (run: CollectionRun): CollectionRun => {
  const { contentHash: ignored, ...payload } = run;
  void ignored;
  return { ...payload, contentHash: createHash("sha256").update(JSON.stringify(payload)).digest("hex") };
};
describe("competitor historical changes", () => {
  it("detects the exact five fixture events with separate knowledge counts", () => { const r = report(); expect(r.counts).toEqual({ changes: 4, knowledgeChanges: 1, coverageChanges: 0 }); expect(r.events.map(e => e.field).sort()).toEqual(["availability","documentSha256","pricePer100gPaise","promotion","sellingPricePaise"]); });
  it("calculates selling price deltas in paise and percent", () => { expect(report().events.find(e => e.field === "sellingPricePaise")).toMatchObject({ before: 12000, after: 9900, delta: -2100, percentChange: -17.5 }); });
  it("calculates unit price without an additional pricing claim", () => { expect(report().events.find(e => e.field === "pricePer100gPaise")).toMatchObject({ before: 20000, after: 16500, delta: -3500, percentChange: -17.5 }); });
  it("marks unknown availability as a knowledge change", () => { expect(report().events.find(e => e.field === "availability")).toMatchObject({ before: "in_stock", after: "unknown", classification: "knowledge_change", percentChange: null }); });
  it("detects known stock transitions as changes", () => { expect(detectCompetitorChanges([first(),changed({ availability: "out_of_stock" })]).events.find(e => e.field === "availability")).toMatchObject({ before: "in_stock", after: "out_of_stock", classification: "change" }); });
  it("detects promotions and document fingerprints", () => { const e = report().events; expect(e.find(x => x.field === "promotion")).toMatchObject({ before: null, after: "Synthetic trial offer" }); expect(e.find(x => x.field === "documentSha256")).toMatchObject({ before: first().documents[0].sha256, after: second().documents[0].sha256, classification: "change" }); });
  it("detects MRP and pack-weight changes", () => { const e = detectCompetitorChanges([first(),changed({ mrpPaise: 13000, packWeightGrams: 50 })]).events; expect(e.find(x => x.field === "mrpPaise")).toMatchObject({ delta: 1000 }); expect(e.find(x => x.field === "packWeightGrams")).toMatchObject({ delta: -10 }); });
  it("does not turn unknown weight into a numeric movement", () => { const e = detectCompetitorChanges([first(),changed({ packWeightGrams: null })]).events; expect(e.find(x => x.field === "packWeightGrams")).toMatchObject({ classification: "knowledge_change", delta: null }); expect(e.find(x => x.field === "pricePer100gPaise")).toMatchObject({ classification: "knowledge_change", percentChange: null }); });
  it("does not divide by zero", () => { const batch = fixtureBatch(1); const zero = collectFixture({ ...batch, prices: [{ ...batch.prices[0], sellingPricePaise: 0 }] }); expect(detectCompetitorChanges([zero,second()]).events.find(x => x.field === "sellingPricePaise")).toMatchObject({ delta: 9900, percentChange: null }); });
  it("separates missing and new entities from observed changes", () => { const b = fixtureBatch(2); const r = detectCompetitorChanges([first(), collectFixture({ ...b, prices: [{ ...b.prices[0], productId: "new-fixture" }], documents: [] })]); expect(r.counts.coverageChanges).toBe(5); expect(r.events.filter(e => e.classification === "coverage_change").every(e => e.delta === null && e.percentChange === null)).toBe(true); });
  it("returns an empty comparison for no or one run", () => { expect(detectCompetitorChanges([]).comparisons).toBe(0); expect(detectCompetitorChanges([first()]).events).toEqual([]); });
  it("deduplicates exact replays and sorts chronology deterministically", () => { expect(detectCompetitorChanges([second(),first(),second()])).toEqual(report()); expect(new Set(report().events.map(e => e.id)).size).toBe(5); });
  it("rejects conflicting run identity and tampered hashes", () => { const b = fixtureBatch(1); expect(() => detectCompetitorChanges([first(),collectFixture({ ...b, prices: [{ ...b.prices[0], sellingPricePaise: 10000 }] })])).toThrow(/Conflicting/); expect(() => detectCompetitorChanges([{ ...first(), contentHash: "0".repeat(64) }])).toThrow(/integrity/); });
  it("rejects rehashed non-synthetic context and invalid derived values", () => { const bad = first(); bad.prices[0] = { ...bad.prices[0], market: "other-market" }; expect(() => detectCompetitorChanges([resign(bad)])).toThrow(/context/); const badPrice = first(); badPrice.prices[0].pricePer100gPaise = 1; expect(() => detectCompetitorChanges([resign(badPrice)])).toThrow(/price observation/); });
  it("preserves both evidence references for actual comparisons", () => { expect(report().events.every(e => e.previousEvidence?.endsWith(first().observedAt) && e.currentEvidence?.endsWith(second().observedAt))).toBe(true); });
  it("does not emit unchanged fields or bridge a missing intermediate observation", () => { const b = fixtureBatch(2); const unchanged = collectFixture({ ...fixtureBatch(1), observedAt: b.observedAt }); expect(detectCompetitorChanges([first(),unchanged]).events).toEqual([]); const missing = collectFixture({ ...b, prices: [], documents: b.documents }); const later = collectFixture({ ...b, observedAt: "2026-12-15T00:00:00.000Z" }); expect(detectCompetitorChanges([first(),missing,later]).events.filter(e => e.field === "sellingPricePaise")).toEqual([]); });
});
