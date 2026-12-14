import { collectFixture, fixtureBatch, type CollectionRun } from "./collection";
import { detectCompetitorChanges, type CompetitorChange } from "./change-detection";
import { COMPETITOR_SOURCES } from "./source-register";

export const money = (paise: number | null) => paise === null ? "Not recorded" : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(paise / 100);
export const entityLabel = (id: string) => id.replaceAll("-", " ").replace(/^./, c => c.toUpperCase());
export const stockLabel = (value: string) => (({ in_stock: "In stock", out_of_stock: "Out of stock", unknown: "Unknown" } as Record<string, string>)[value] ?? value);
export const evidenceId = (runId: string, kind: "product" | "document", id: string) => `evidence-${runId}-${kind}-${id}`;
export const fieldLabel: Record<CompetitorChange["field"], string> = {
  sellingPricePaise: "Selling price", mrpPaise: "MRP", packWeightGrams: "Pack weight", pricePer100gPaise: "Price per 100g", availability: "Stock status", promotion: "Promotion", documentSha256: "Document fingerprint", productPresence: "Product observation coverage", documentPresence: "Document observation coverage",
};
export function displayValue(field: CompetitorChange["field"], value: CompetitorChange["before"]): string {
  if (value === null) return field === "promotion" ? "No recorded offer" : "Not recorded";
  if (typeof value === "number") return field === "packWeightGrams" ? `${value} g` : money(value);
  if (field === "availability") return stockLabel(value);
  return value;
}

/** Public dashboard is a calculated, credential-free demonstration, not live monitoring. */
export function buildCompetitorDashboard(history: readonly CollectionRun[]) {
  const changes = detectCompetitorChanges(history);
  const runs = [...new Map(history.map(run => [run.runId, run])).values()].sort((a, b) => a.observedAt.localeCompare(b.observedAt));
  const ids = [...new Set(runs.flatMap(run => run.prices.map(p => p.productId)))].sort();
  const products = ids.map(id => ({ id, observations: runs.map(run => ({ runId: run.runId, observedAt: run.observedAt, price: run.prices.find(p => p.productId === id) ?? null })) }));
  return { provenance: changes.provenance, source: "built_in_synthetic_fixtures" as const, runs, changes, products, sources: COMPETITOR_SOURCES.map(s => ({ ...s, automaticCollectionEnabled: false as const })) };
}
export function getCompetitorDashboard() {
  return buildCompetitorDashboard([collectFixture(fixtureBatch(1)), collectFixture(fixtureBatch(2))]);
}
