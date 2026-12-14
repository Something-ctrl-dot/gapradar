import { createHash } from "node:crypto";
import type { PriceObservation, DocumentObservation } from "./source-register";

const SOURCE = "synthetic-fixture";
const ORIGIN = "https://example.test/";
const LABEL = "SYNTHETIC_TEST_DATA" as const;
const METHOD = "synthetic_fixture" as const;
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const sha = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
function money(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0 && value <= 1_000_000_000;
}
function validTime(value: string): boolean {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
}

export type FixturePrice = Pick<PriceObservation, "productId" | "currency" | "sellingPricePaise" | "mrpPaise" | "packWeightGrams" | "availability" | "promotion">;
export type FixtureDocument = { documentId: string; text: string };
export type FixtureBatch = {
  provenance: "SYNTHETIC_TEST_DATA";
  observedAt: string;
  prices: readonly FixturePrice[];
  documents: readonly FixtureDocument[];
};
export type PriceSnapshot = PriceObservation & { pricePer100gPaise: number | null };
export type CollectionRun = {
  schemaVersion: 1;
  runId: string;
  provenance: "SYNTHETIC_TEST_DATA";
  observedAt: string;
  status: "completed";
  prices: PriceSnapshot[];
  documents: DocumentObservation[];
  contentHash: string;
};

export function pricePer100gPaise(price: number, grams: number | null): number | null {
  check(money(price), "Invalid price in integer paise");
  if (grams === null) return null;
  check(Number.isSafeInteger(grams) && grams > 0 && grams <= 1_000_000, "Invalid pack weight");
  return Math.round(price * 100 / grams);
}

function context(id: string, kind: "product" | "document", time: string) {
  check(typeof id === "string" && ID.test(id), "Invalid fixture identity");
  return { sourceId: SOURCE, provenance: LABEL, collectionMethod: METHOD,
    sourceUrl: `${ORIGIN}${kind}/${id}`, evidenceReference: `fixture:${kind}:${id}:${time}`,
    observedAt: time, market: "synthetic-india-direct" };
}

/** Offline adapter only. No network, user-supplied URLs or observed data accepted. */
export function collectFixture(batch: FixtureBatch): CollectionRun {
  check(batch.provenance === LABEL, "Only synthetic fixtures are enabled");
  check(validTime(batch.observedAt), "Invalid UTC observation timestamp");
  check(Array.isArray(batch.prices) && Array.isArray(batch.documents) && batch.prices.length <= 25 && batch.documents.length <= 25 && batch.prices.length + batch.documents.length > 0, "Invalid fixture size");
  const seenPrices = new Set<string>();
  const seenDocs = new Set<string>();
  const prices = batch.prices.map((p): PriceSnapshot => {
    const base = context(p.productId, "product", batch.observedAt);
    check(!seenPrices.has(p.productId), "Duplicate product in collection");
    seenPrices.add(p.productId);
    check(p.currency === "INR" && money(p.sellingPricePaise), "Invalid price or currency");
    check(p.mrpPaise === null || (money(p.mrpPaise) && p.mrpPaise >= p.sellingPricePaise), "Invalid MRP");
    check(["in_stock", "out_of_stock", "unknown"].includes(p.availability), "Invalid availability");
    check(p.promotion === null || (typeof p.promotion === "string" && p.promotion.length <= 200), "Invalid promotion");
    return { ...base, productId: p.productId, currency: p.currency, sellingPricePaise: p.sellingPricePaise,
      mrpPaise: p.mrpPaise, packWeightGrams: p.packWeightGrams, availability: p.availability,
      promotion: p.promotion, pricePer100gPaise: pricePer100gPaise(p.sellingPricePaise, p.packWeightGrams) };
  }).sort((a,b) => a.productId.localeCompare(b.productId));
  const documents = batch.documents.map((d): DocumentObservation => {
    const base = context(d.documentId, "document", batch.observedAt);
    check(!seenDocs.has(d.documentId), "Duplicate document in collection");
    seenDocs.add(d.documentId);
    check(typeof d.text === "string" && d.text.length > 0 && Buffer.byteLength(d.text, "utf8") <= 65_536, "Invalid fixture document");
    return { ...base, documentId: d.documentId, sha256: sha(d.text), contentType: "text/plain; charset=utf-8" };
  }).sort((a,b) => a.documentId.localeCompare(b.documentId));
  const payload = { schemaVersion: 1 as const, runId: `fixture-${batch.observedAt.replace(/[:.]/g, "-")}`, provenance: LABEL,
    observedAt: batch.observedAt, status: "completed" as const, prices, documents };
  return { ...payload, contentHash: sha(JSON.stringify(payload)) };
}

export function fixtureBatch(version: 1 | 2): FixtureBatch {
  check(version === 1 || version === 2, "Invalid fixture version");
  return { provenance: LABEL, observedAt: version === 1 ? "2026-12-13T00:00:00.000Z" : "2026-12-14T00:00:00.000Z",
    prices: [
      { productId: "sample-protein-bar-60g", currency: "INR", sellingPricePaise: version === 1 ? 12000 : 9900, mrpPaise: 12000, packWeightGrams: 60, availability: "in_stock", promotion: version === 1 ? null : "Synthetic trial offer" },
      { productId: "sample-makhana-80g", currency: "INR", sellingPricePaise: 14900, mrpPaise: 16900, packWeightGrams: 80, availability: version === 1 ? "in_stock" : "unknown", promotion: null },
      { productId: "sample-millet-snack", currency: "INR", sellingPricePaise: 6000, mrpPaise: null, packWeightGrams: null, availability: "unknown", promotion: null },
    ], documents: [{ documentId: "sample-product-catalogue", text: version === 1 ? "Synthetic catalogue v1: protein bar and makhana." : "Synthetic catalogue v2: protein bar, makhana and millet snack." }] };
}
