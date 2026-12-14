# Competitor Watch — Day 2A: offline collection

Only the built-in synthetic adapter is enabled. No brand websites, real pricing, survey data, external APIs, credentials, database calls, or AI. Source permissions from Day 1 remain unchanged. Dates and sample product identities are invented fixtures, not collection dates or live observations.

The adapter validates integer INR paise, nullable MRP/weight, known or unknown stock, canonical UTC timestamps and unique SKU/document IDs within a batch. Price per 100 g is rounded to the nearest paise, or null for unknown weight. MRP below selling price is rejected for this fixture schema. The SHA-256 fingerprint hashes exact UTF-8 document text; it does not detect semantic equivalence and no document text is stored. A collection run is only saved after the entire fixture batch validates; failed batches leave no successful observation. Each run is append-only, with deterministic ID and content hash. An exact replay is a no-op, a conflicting replay fails. Hashes detect accidental corruption, not malicious local tampering; history is not a security boundary for arbitrary inputs.

Local history lives in `~/.gapradar-competitor-watch/fixtures`, outside the repository. It is not a database or a public snapshot. No raw documents are persisted. The CLI prints aggregate run counts. Node 24 supports the TypeScript stripping flag; no dependency changes.

Terminal 2 (server stopped):

```sh
node --experimental-strip-types scripts/competitor-collect.mjs collect 1
node --experimental-strip-types scripts/competitor-collect.mjs collect 2
node --experimental-strip-types scripts/competitor-collect.mjs collect 2
node --experimental-strip-types scripts/competitor-collect.mjs status
```

On a new history directory expect created, created, already_exists; 2 runs, 6 price and 2 document observations. Rerunning earlier commands must not inflate counts. Twelve Vitest cases cover validation, normalization, fingerprints and idempotent append-only persistence.

Next: Day 2B isolated Supabase schema and service-role-only persistence/negative access tests. Live adapters require explicit source approval and network security validation; failed collection logs, scheduling, change detection, reporting and delivery are not implemented here.
