# Competitor Watch — Day 1 foundation

Status: source register and proposed storage contracts only. No collector, live prices, database migration, schedule or delivery integration yet. Scope: up to 25 healthy-snack SKUs across five candidate brands; daily collection and weekly reporting are targets, not observed performance.

## Source rules

Reviewed 2026-12-14: see `src/lib/competitors/source-register.ts` for official policy links and restrictions. All five candidates are disabled for automated collection. A public page, robots.txt permission or accessible endpoint is not by itself a licence. Re-check terms and obtain documented scope, expiry, permitted endpoint, data retention and redistribution rights before enabling any source. Manual collection also requires appropriate permission for the intended use. Do not bypass access controls, use private endpoints, or collect personal data. Test with synthetic fixtures only until permissions exist. The approval helper is a precheck; the future network adapter must enforce host/IP validation, redirect revalidation, response-size limits, timeouts and rate limits. Approval evidence is private; no credentials in the register.

## Proposed database model (not applied)

| Table | Purpose / key requirements |
|---|---|
| competitor_sources | Source ID, permission decision, review and expiry, permitted endpoint references |
| competitor_products | Stable product ID, source SKU, brand, variant, pack size, channel and market; unique source/SKU/channel/market |
| competitor_collection_runs | Run ID, idempotency key, timestamps, provenance, status and failure counters |
| competitor_price_observations | Append-only, product and run IDs, observed time, INR integer paise, pack grams, stock, promotion, evidence URL; unique run/product/context |
| competitor_document_observations | Append-only document identity, run, hash, observed time and evidence reference; no full document redistribution by default |
| competitor_changes | Old/new observation IDs, deterministic change type and magnitude; unique old/new/type |
| competitor_reports | Evidence-linked report, provenance, generation status and version |
| competitor_deliveries | Report/channel unique idempotency key, attempt status, external message/page ID, delivery timestamp |

Separate observed competitor data from synthetic fixtures in all queries, reports and comparisons. No participant responses or existing synthetic review data enter this pipeline. Enforce foreign keys, nonnegative integer money, positive known weights, valid timestamps and provenance/method consistency with runtime and database checks in later phases. Unknown weights or stock stay unknown, not zero. Compare the same SKU, pack, channel, currency and market; normalize price per 100 g only when weight is known. Failed collection is stale/missing, not a zero price or out-of-stock event. Use only source-linked facts for report generation and human review for proposed actions.

Future migrations will use isolated competitor tables, RLS, explicit service-role-only grants and negative anon-access tests. No existing database tables, agents, scoring, review data or survey data are modified. Production remains credential-free and public snapshots must be separately reviewed before publication.

## Acceptance for Day 1

- Five distinct candidate entries and official policy links where verified.
- All current automated targets blocked by default.
- Hypothetical approvals require explicit reference, exact HTTPS URL and valid dates.
- Eight new Vitest cases; existing tests remain unchanged.
- No network calls, no secrets, no schema applied.
