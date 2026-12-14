import assert from "node:assert/strict";
import { homedir } from "node:os";
import { join } from "node:path";
import { collectFixture, fixtureBatch } from "../src/lib/competitors/collection.ts";
import { readFixtureHistory } from "../src/lib/competitors/local-history.ts";
import { detectCompetitorChanges } from "../src/lib/competitors/change-detection.ts";

async function readDatabaseFixtures() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Missing existing Supabase configuration");
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash || parsed.port || parsed.pathname !== "/" || !parsed.hostname.endsWith(".supabase.co")) throw new Error("Expected hosted Supabase project URL");
  const { createClient } = await import("@supabase/supabase-js");
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const expected = [collectFixture(fixtureBatch(1)), collectFixture(fixtureBatch(2))];
  const ids = expected.map(r => r.runId);
  const result = await db.from("competitor_collection_runs").select("run_id,observed_at,content_hash,payload,provenance").in("run_id", ids).order("run_id");
  if (result.error) throw new Error("Database read failed");
  assert.equal(result.data.length, 2);
  for (const run of expected) {
    const { contentHash, ...payload } = run;
    const row = result.data.find(r => r.run_id === run.runId);
    assert.equal(row?.content_hash, contentHash);
    assert.equal(row?.provenance, run.provenance);
    assert.equal(new Date(row?.observed_at).toISOString(), run.observedAt);
    assert.deepEqual(row?.payload, payload);
  }
  // JSONB key order differs from original JSON. Reuse the exact verified canonical
  // fixture object so that the original byte-order-sensitive hash remains valid.
  return expected;
}
try {
  const [mode = "local", ...rest] = process.argv.slice(2);
  if (rest.length || !["local", "db"].includes(mode)) throw new Error("Usage: competitor-changes.mjs local|db");
  const history = mode === "db" ? await readDatabaseFixtures() : await readFixtureHistory(join(homedir(), ".gapradar-competitor-watch", "fixtures"));
  const report = detectCompetitorChanges(history);
  console.log(JSON.stringify({ source: mode === "db" ? "supabase_verified_two_fixture_payloads" : "local_fixture_history", ...report, aiCalls: 0, competitorWebsiteCalls: 0 }, null, 2));
} catch {
  console.error("Competitor change detection failed: check mode, fixture history, integrity or database configuration. No data was written.");
  process.exitCode = 1;
}
