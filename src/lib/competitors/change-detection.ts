import { createHash } from "node:crypto";
import type { CollectionRun, PriceSnapshot } from "./collection";

const PROVENANCE = "SYNTHETIC_TEST_DATA" as const;
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const SHA = /^[a-f0-9]{64}$/;
const hash = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");
const numericFields = ["sellingPricePaise", "mrpPaise", "packWeightGrams", "pricePer100gPaise"] as const;
type Field = typeof numericFields[number] | "availability" | "promotion" | "documentSha256" | "productPresence" | "documentPresence";
type Value = string | number | null;
export type CompetitorChange = {
  id: string;
  provenance: typeof PROVENANCE;
  entityType: "product" | "document";
  entityId: string;
  field: Field;
  classification: "change" | "knowledge_change" | "coverage_change";
  before: Value;
  after: Value;
  delta: number | null;
  percentChange: number | null;
  previousRunId: string;
  currentRunId: string;
  previousObservedAt: string;
  currentObservedAt: string;
  previousEvidence: string | null;
  currentEvidence: string | null;
};
function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
function integer(value: number, min: number, max: number) {
  return Number.isSafeInteger(value) && value >= min && value <= max;
}
function validateRun(run: CollectionRun) {
  const { contentHash, ...payload } = run;
  check(run.provenance === PROVENANCE && run.schemaVersion === 1 && run.status === "completed", "Only completed synthetic runs are supported");
  check(typeof run.observedAt === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(run.observedAt) && Number.isFinite(Date.parse(run.observedAt)) && new Date(run.observedAt).toISOString() === run.observedAt && run.runId === `fixture-${run.observedAt.replace(/[:.]/g, "-")}`, "Invalid run identity or timestamp");
  check(Array.isArray(run.prices) && Array.isArray(run.documents) && run.prices.length <= 25 && run.documents.length <= 25 && run.prices.length + run.documents.length > 0 && SHA.test(contentHash) && hash(JSON.stringify(payload)) === contentHash, "Invalid run integrity or size");
  const context = (o: CollectionRun["prices"][number] | CollectionRun["documents"][number], id: string, kind: "product" | "document") => {
    check(typeof id === "string" && ID.test(id) && o.sourceId === "synthetic-fixture" && o.provenance === PROVENANCE && o.collectionMethod === "synthetic_fixture" && o.market === "synthetic-india-direct" && o.observedAt === run.observedAt && o.sourceUrl === `https://example.test/${kind}/${id}` && o.evidenceReference === `fixture:${kind}:${id}:${run.observedAt}`, "Invalid observation context");
  };
  const products = new Set<string>();
  for (const p of run.prices) {
    context(p, p.productId, "product");
    check(!products.has(p.productId), "Duplicate product observation");
    products.add(p.productId);
    check(p.currency === "INR" && integer(p.sellingPricePaise, 0, 1_000_000_000) && (p.mrpPaise === null || integer(p.mrpPaise, p.sellingPricePaise, 1_000_000_000)) && (p.packWeightGrams === null || integer(p.packWeightGrams, 1, 1_000_000)) && p.pricePer100gPaise === (p.packWeightGrams === null ? null : Math.round(p.sellingPricePaise * 100 / p.packWeightGrams)) && ["in_stock", "out_of_stock", "unknown"].includes(p.availability) && (p.promotion === null || (typeof p.promotion === "string" && p.promotion.length <= 200)), "Invalid price observation");
  }
  const documents = new Set<string>();
  for (const d of run.documents) {
    context(d, d.documentId, "document");
    check(!documents.has(d.documentId) && typeof d.sha256 === "string" && SHA.test(d.sha256) && d.contentType === "text/plain; charset=utf-8", "Invalid or duplicate document observation");
    documents.add(d.documentId);
  }
}

/** Adjacent completed snapshots only. Missing and unknown observations are not market changes. */
export function detectCompetitorChanges(history: readonly CollectionRun[]) {
  const unique = new Map<string, CollectionRun>();
  for (const run of history) {
    validateRun(run);
    const previous = unique.get(run.runId);
    check(!previous || previous.contentHash === run.contentHash, "Conflicting run identity");
    unique.set(run.runId, run);
  }
  const runs = [...unique.values()].sort((a,b) => a.observedAt.localeCompare(b.observedAt));
  const events: CompetitorChange[] = [];
  for (let i = 1; i < runs.length; i++) {
    const previous = runs[i-1];
    const current = runs[i];
    const add = (entityType: CompetitorChange["entityType"], entityId: string, field: Field, before: Value, after: Value, classification: CompetitorChange["classification"], previousEvidence: string | null, currentEvidence: string | null) => {
      if (before === after) return;
      const delta = classification === "change" && typeof before === "number" && typeof after === "number" ? after - before : null;
      const percentChange = delta !== null && typeof before === "number" && before !== 0 ? Math.round(delta / before * 10_000) / 100 : null;
      events.push({ id: hash(JSON.stringify([previous.runId, current.runId, entityType, entityId, field])), provenance: PROVENANCE, entityType, entityId, field, classification, before, after, delta, percentChange, previousRunId: previous.runId, currentRunId: current.runId, previousObservedAt: previous.observedAt, currentObservedAt: current.observedAt, previousEvidence, currentEvidence });
    };
    const a = new Map(previous.prices.map(p => [p.productId, p]));
    const b = new Map(current.prices.map(p => [p.productId, p]));
    for (const id of [...new Set([...a.keys(), ...b.keys()])].sort()) {
      const old = a.get(id), next = b.get(id);
      const beforeRef = old?.evidenceReference ?? null, afterRef = next?.evidenceReference ?? null;
      if (!old || !next) {
        add("product", id, "productPresence", old ? "observed" : "not_observed", next ? "observed" : "not_observed", "coverage_change", beforeRef, afterRef);
        continue;
      }
      const field = (name: typeof numericFields[number] | "availability" | "promotion", classification: CompetitorChange["classification"]) => add("product", id, name, old[name], next[name], classification, beforeRef, afterRef);
      const isKnown = (p: PriceSnapshot, name: typeof numericFields[number]) => p[name] !== null;
      for (const name of numericFields) field(name, isKnown(old, name) && isKnown(next, name) ? "change" : "knowledge_change");
      field("availability", old.availability === "unknown" || next.availability === "unknown" ? "knowledge_change" : "change");
      field("promotion", "change"); // null is no recorded offer in this fixture schema
    }
    const ad = new Map(previous.documents.map(d => [d.documentId, d]));
    const bd = new Map(current.documents.map(d => [d.documentId, d]));
    for (const id of [...new Set([...ad.keys(), ...bd.keys()])].sort()) {
      const old = ad.get(id), next = bd.get(id);
      if (!old || !next) add("document", id, "documentPresence", old ? "observed" : "not_observed", next ? "observed" : "not_observed", "coverage_change", old?.evidenceReference ?? null, next?.evidenceReference ?? null);
      else add("document", id, "documentSha256", old.sha256, next.sha256, "change", old.evidenceReference, next.evidenceReference);
    }
  }
  return {
    schemaVersion: 1 as const, provenance: PROVENANCE,
    runs: runs.length, comparisons: Math.max(0, runs.length - 1),
    runIds: runs.map(r => r.runId),
    counts: { changes: events.filter(e => e.classification === "change").length, knowledgeChanges: events.filter(e => e.classification === "knowledge_change").length, coverageChanges: events.filter(e => e.classification === "coverage_change").length },
    events,
    limitations: ["Synthetic test observations, not live competitor prices.", "Events are field changes, not distinct products; selling price and unit price may describe the same movement.", "Not observed is not discontinued; unknown stock is not out of stock.", "A changed document fingerprint indicates different content bytes, not a verified strategic change.", "Only adjacent completed snapshots are compared; no failed-run or missing-day inference."]
  };
}
