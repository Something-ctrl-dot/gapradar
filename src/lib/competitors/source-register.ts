/** Day 1: source policy and observation contracts. No network or database access. */
export type SourceDecision = "restricted" | "unverified" | "approved";
export type CompetitorSource = Readonly<{
  id: string;
  brand: string;
  website: string;
  policyUrl: string | null;
  reviewedOn: string;
  decision: SourceDecision;
  rationale: string;
  approval?: Readonly<{
    reference: string;
    expiresOn: string;
    exactUrls: readonly string[];
  }>;
}>;

export const COMPETITOR_SOURCES = [
  { id: "the-whole-truth", brand: "The Whole Truth", website: "https://thewholetruthfoods.com/", policyUrl: "https://thewholetruthfoods.com/pages/terms-of-service", reviewedOn: "2026-12-14", decision: "restricted", rationale: "Website terms restrict scraping, crawling and data mining." },
  { id: "yoga-bar", brand: "Yoga Bar", website: "https://www.yogabars.in/", policyUrl: "https://www.yogabars.in/pages/terms-conditions", reviewedOn: "2026-12-14", decision: "restricted", rationale: "Website terms restrict scraping, crawling and data mining." },
  { id: "ritebite", brand: "RiteBite Max Protein", website: "https://ritebite.com/", policyUrl: null, reviewedOn: "2026-12-14", decision: "unverified", rationale: "No suitable automated collection permission verified." },
  { id: "farmley", brand: "Farmley", website: "https://www.farmley.com/", policyUrl: "https://www.farmley.com/policies/refund-policy", reviewedOn: "2026-12-14", decision: "restricted", rationale: "Published policy restricts product-data collection and extraction tools." },
  { id: "happilo", brand: "Happilo", website: "https://happilo.com/", policyUrl: "https://happilo.com/pages/terms-of-services", reviewedOn: "2026-12-14", decision: "restricted", rationale: "Terms prohibit crawling and scraping." },
] as const satisfies readonly CompetitorSource[];

function validDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Fail closed. This is a policy precheck, not a complete network-security control. */
export function canCollectAutomatically(source: CompetitorSource, targetUrl: string, today: string): boolean {
  if (source.decision !== "approved" || !source.approval) return false;
  const approval = source.approval;
  if (!approval.reference.trim() || !validDay(today) || !validDay(source.reviewedOn) || !validDay(approval.expiresOn)) return false;
  if (source.reviewedOn > today || approval.expiresOn < today) return false;
  try {
    const target = new URL(targetUrl);
    if (target.protocol !== "https:" || target.username || target.password || target.hash || target.port) return false;
    return target.href === targetUrl && approval.exactUrls.includes(targetUrl);
  } catch {
    return false;
  }
}

/** Proposed storage contracts; runtime validation and persistence come in later stages. */
export type ObservationProvenance = "SYNTHETIC_TEST_DATA" | "OBSERVED_COMPETITOR_DATA";
export type CollectionMethod = "synthetic_fixture" | "authorized_feed" | "approved_api" | "permitted_manual";
export type ObservationContext = Readonly<{
  sourceId: string;
  provenance: ObservationProvenance;
  collectionMethod: CollectionMethod;
  sourceUrl: string;
  evidenceReference: string;
  observedAt: string; // ISO 8601 with timezone
  market: string; // comparable geography/channel; do not store customer addresses
}>;
export type PriceObservation = ObservationContext & Readonly<{
  productId: string; // stable SKU / variant / pack identity
  currency: "INR";
  sellingPricePaise: number; // integer; validate before persistence
  mrpPaise: number | null;
  packWeightGrams: number | null;
  availability: "in_stock" | "out_of_stock" | "unknown";
  promotion: string | null;
}>;
export type DocumentObservation = ObservationContext & Readonly<{
  documentId: string;
  sha256: string; // permitted document bytes; validate before persistence
  contentType: string;
}>;
