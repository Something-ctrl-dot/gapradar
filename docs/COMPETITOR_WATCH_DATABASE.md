# Competitor Watch — Day 2B: isolated fixture database

This migration creates three new public-schema tables for synthetic run envelopes, price observations and document fingerprints. It does not modify existing customer tables or enable live collection. The run envelope is retained for exact replay comparison and readback; normalized child rows make later queries easier. All stored observations are synthetic. The current CLI deliberately accepts exactly the two built-in Day 2A fixtures; the database function validates the synthetic envelope and observations, checks the SHA-256 of the exact payload bytes, and uses a single transaction per RPC. It does not attest that a caller-supplied synthetic value is an actual price. No raw documents, AI calls or competitor website calls.

RLS is enabled without public policies. Explicit grants give service_role SELECT and EXECUTE only; a SECURITY DEFINER function owned by the migration owner performs inserts. It has an empty search_path, fully qualified table references and no dynamic SQL. Do not expose the secret key to clients. An owner/admin can still change data; this is not tamper-proof storage.

## Apply and verify

1. Terminal 1: keep the Next.js server stopped. Terminal 2: apply the patch, run lint, typecheck and tests before making database changes.
2. Supabase SQL Editor: open `supabase/migrations/20261214000000_competitor_fixture_storage.sql` locally, copy the entire file into a new query in the existing GapRadar project, run once. It uses a transaction and intentionally fails if an object already exists; do not drop or replace objects to force it through.
3. Terminal 2: `node --env-file=.env.local --experimental-strip-types scripts/competitor-sync-db.mjs`. Uses existing SUPABASE_URL and SUPABASE_SECRET_KEY only. Expected: 2 runs, 6 prices, 2 documents, exactReadback true, each replay already_exists, each conflicting replay and wrong hash rejected. First status may be created or already_exists. The script performs Supabase network requests, but no competitor network or AI requests. Never paste keys.
4. Supabase SQL Editor: execute the whole `supabase/tests/competitor_fixture_storage_checks.sql` file as owner. It verifies RLS, effective grants, real SQL permission denial for anon/authenticated, direct service_role update denial and rollback of a failed batch. The test transaction rolls back. Expected PASS message; depending on SQL Editor presentation, rollback may be the only displayed result. No test fixture from year 2099 should remain. SQL role tests are not separate end-to-end public HTTP tests.
5. Terminal 2: rerun sync and full app checks. Do not commit until both database and app verification pass. Historical fixture files stay outside the repo.

Next: change detection; the live-source permission gate remains closed. No schedules, actual prices, reporting or Slack/Notion delivery yet.
