import { describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { collectFixture, fixtureBatch, pricePer100gPaise, type FixtureBatch } from "../competitors/collection";
import { readFixtureHistory, saveFixtureRun } from "../competitors/local-history";

const first = () => fixtureBatch(1);
const changed = (fields: Partial<FixtureBatch["prices"][number]>) => { const b = first(); return { ...b, prices: [{ ...b.prices[0], ...fields }] }; };
async function withHistory(fn: (dir: string) => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), "gapradar-cw-"));
  try { await fn(dir); } finally { await rm(dir, { recursive: true, force: true }); }
}
describe("competitor fixture collection", () => {
  it("collects three prices and one fingerprint with synthetic provenance", () => { const r = collectFixture(first()); expect(r.prices).toHaveLength(3); expect(r.documents).toHaveLength(1); expect(r.provenance).toBe("SYNTHETIC_TEST_DATA"); expect(r.documents[0].sha256).toMatch(/^[a-f0-9]{64}$/); });
  it("calculates normalized prices in integer paise", () => { expect(pricePer100gPaise(14900,80)).toBe(18625); expect(pricePer100gPaise(9900,60)).toBe(16500); });
  it("keeps unknown weights and availability unknown", () => { expect(pricePer100gPaise(6000,null)).toBeNull(); expect(collectFixture(first()).prices.find(p => p.productId === "sample-millet-snack")?.availability).toBe("unknown"); });
  it("rejects negative, fractional and nonfinite money", () => { for (const sellingPricePaise of [-1, 0.5, Infinity, NaN]) expect(() => collectFixture(changed({ sellingPricePaise }))).toThrow(); });
  it("rejects invalid MRP and currency", () => { expect(() => collectFixture(changed({ mrpPaise: 1 }))).toThrow(); expect(() => collectFixture(changed({ currency: "USD" as "INR" }))).toThrow(); });
  it("rejects invalid weights", () => { for (const weight of [0,-1,0.5,Infinity]) expect(() => pricePer100gPaise(100,weight)).toThrow(); });
  it("rejects non-synthetic provenance and invalid times", () => { expect(() => collectFixture({ ...first(), provenance: "OBSERVED_COMPETITOR_DATA" as FixtureBatch["provenance"] })).toThrow(); expect(() => collectFixture({ ...first(), observedAt: "2026-02-30T00:00:00.000Z" })).toThrow(); });
  it("rejects duplicates and invalid identifiers", () => { const b = first(); expect(() => collectFixture({ ...b, prices: [b.prices[0],b.prices[0]] })).toThrow(); expect(() => collectFixture(changed({ productId: "../escape" }))).toThrow(); });
  it("fingerprints changes without storing document text", () => { const a=collectFixture(first()); const b=collectFixture(fixtureBatch(2)); expect(a.documents[0].sha256).not.toBe(b.documents[0].sha256); expect(a.documents[0]).not.toHaveProperty("text"); });
  it("is deterministic for reordered input", () => { const b=first(); expect(collectFixture(b)).toEqual(collectFixture({ ...b, prices: [...b.prices].reverse() })); });
  it("stores both historical runs and safely replays the same run", async () => withHistory(async dir => { const a=collectFixture(first()); expect(await saveFixtureRun(dir,a)).toBe("created"); expect(await saveFixtureRun(dir,a)).toBe("already_exists"); await saveFixtureRun(dir,collectFixture(fixtureBatch(2))); expect(await readFixtureHistory(dir)).toHaveLength(2); }));
  it("rejects conflicting or tampered run without overwriting", async () => withHistory(async dir => { const a=collectFixture(first()); await saveFixtureRun(dir,a); await expect(saveFixtureRun(dir,collectFixture(changed({ sellingPricePaise: 10000 })))).rejects.toThrow(/conflict/); await expect(saveFixtureRun(dir,{...a,contentHash:"bad"})).rejects.toThrow(/integrity/); expect(await readFixtureHistory(dir)).toEqual([a]); }));
});
