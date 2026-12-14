# Competitor Watch — Day 3: historical change detection

Synthetic test data only. The detector compares adjacent completed collection snapshots after validating fixture context, timestamps, identity, currency, derived prices and content hashes. It calculates field changes, not unique affected products or market significance. Exact replays are deduplicated; conflicting identities fail closed. Stable event IDs include both run IDs, entity type, ID and field. Both evidence references are retained where available.

- Monetary deltas use integer paise; pack weight uses grams. Percentages are relative to the previous known nonzero value, rounded to two decimals. Unknown or zero baseline percentages are null, not zero.
- Changes between known price, pack weight, stock and fingerprint values are actual fixture field changes. Missing products/documents are coverage changes, not launches or discontinuations. Unknown availability or nullable numeric fields are knowledge changes, not confirmed movements. Null promotion means no recorded offer in this fixture schema.
- Fingerprints prove only different bytes; the original document content is not stored. Missing intervals are not bridged and no failed collection is inferred.

Terminal 2, server stopped:

```sh
node --experimental-strip-types scripts/competitor-changes.mjs local
node --env-file=.env.local --experimental-strip-types scripts/competitor-changes.mjs db
```

Local mode reads the validated local fixture history. DB mode reads only the two original fixture run payloads from Supabase, verifies their hashes, timestamps and exact JSON values against the canonical built-in fixtures, then calculates the same result. It is read-only, does not scan arbitrary database runs, does not read credentials into output, and does not recheck normalized child rows (Day 2B already tested their exact readback). The module computes events on demand; no migration, new tables or stored events are required yet. No live sources or AI calls.

Expected for the two original fixtures: 2 runs, 1 comparison, 4 field changes (selling price 12000→9900 paise, normalized price 20000→16500 paise, promotion, document SHA-256), 1 knowledge change (makhana stock becomes unknown), 0 coverage changes. Both price changes are −17.5%; do not count them as two separate price cuts. Sixteen new Vitest cases exercise calculations, evidence, deterministic ordering, coverage and integrity failures.
