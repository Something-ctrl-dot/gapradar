import assert from "node:assert/strict";
import { homedir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { collectFixture, fixtureBatch } from "../src/lib/competitors/collection.ts";
import { readFixtureHistory } from "../src/lib/competitors/local-history.ts";

const hash = (text) => createHash("sha256").update(text, "utf8").digest("hex");
const fail = (message) => { throw new Error(message); };
const checked = (result, stage) => {
  if (result.error) fail(`${stage}: database request failed (${result.error.code || "unknown"})`);
  return result.data;
};
async function main() {
  if (process.argv.length !== 2) fail("Usage: competitor-sync-db.mjs (no arguments)");
  const directory = join(homedir(), ".gapradar-competitor-watch", "fixtures");
  const history = await readFixtureHistory(directory);
  const expected = [collectFixture(fixtureBatch(1)), collectFixture(fixtureBatch(2))];
  // Accept exactly the two built-in fixtures, never arbitrary local observations.
  assert.deepEqual(history, expected, "Local history must contain exactly the two original synthetic fixtures");
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) fail("Missing existing Supabase environment configuration");
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash || !parsed.hostname.endsWith(".supabase.co")) fail("Expected hosted Supabase project URL");
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const statuses = [];
  for (const run of expected) {
    const { contentHash, ...payload } = run;
    const text = JSON.stringify(payload);
    assert.equal(hash(text), contentHash);
    const args = { p_payload: text, p_hash: contentHash };
    const first = checked(await db.rpc("competitor_store_fixture_run", args), "Store fixture");
    if (!['created', 'already_exists'].includes(first)) fail("Unexpected storage status");
    const replay = checked(await db.rpc("competitor_store_fixture_run", args), "Replay fixture");
    assert.equal(replay, "already_exists");
    // A valid hash for different content with the same run ID must not overwrite history.
    const changed = structuredClone(payload);
    changed.prices[0].promotion = "Synthetic conflicting replay";
    const conflictText = JSON.stringify(changed);
    const conflict = await db.rpc("competitor_store_fixture_run", { p_payload: conflictText, p_hash: hash(conflictText) });
    if (!conflict.error || conflict.error.code !== "23505") fail("Conflicting replay was not rejected as expected");
    const badHash = await db.rpc("competitor_store_fixture_run", { p_payload: text, p_hash: "0".repeat(64) });
    if (!badHash.error || badHash.error.code !== "22023") fail("Invalid hash was not rejected as expected");
    statuses.push({ runId: run.runId, first, replay, conflictRejected: true, invalidHashRejected: true });
  }
  const ids = expected.map(r => r.runId);
  const runs = checked(await db.from("competitor_collection_runs").select("run_id,content_hash,payload,provenance").in("run_id", ids).order("run_id"), "Read runs");
  const prices = checked(await db.from("competitor_price_observations").select("run_id,product_id,selling_price_paise,mrp_paise,pack_weight_grams,price_per_100g_paise,observation").in("run_id", ids).order("run_id").order("product_id"), "Read prices");
  const docs = checked(await db.from("competitor_document_observations").select("run_id,document_id,sha256,observation").in("run_id", ids).order("run_id").order("document_id"), "Read documents");
  assert.equal(runs.length, 2); assert.equal(prices.length, 6); assert.equal(docs.length, 2);
  for (const run of expected) {
    const { contentHash, ...payload } = run;
    const saved = runs.find(r => r.run_id === run.runId);
    assert.equal(saved?.content_hash, contentHash);
    assert.equal(saved?.provenance, "SYNTHETIC_TEST_DATA");
    assert.deepEqual(saved?.payload, payload);
    for (const p of run.prices) {
      const row = prices.find(r => r.run_id === run.runId && r.product_id === p.productId);
      assert.deepEqual(row?.observation, p);
      assert.equal(row.selling_price_paise, p.sellingPricePaise);
      assert.equal(row.mrp_paise, p.mrpPaise);
      assert.equal(row.pack_weight_grams, p.packWeightGrams);
      assert.equal(row.price_per_100g_paise, p.pricePer100gPaise);
    }
    for (const d of run.documents) {
      const row = docs.find(r => r.run_id === run.runId && r.document_id === d.documentId);
      assert.deepEqual(row?.observation, d);
      assert.equal(row.sha256, d.sha256);
    }
  }
  console.log(JSON.stringify({ provenance: "SYNTHETIC_TEST_DATA", statuses, verifiedRuns: runs.length, verifiedPrices: prices.length, verifiedDocuments: docs.length, exactReadback: true, aiCalls: 0, competitorWebsiteCalls: 0 }, null, 2));
}
try { await main(); } catch (error) {
  // Avoid dumping request headers, tokens, payloads or assertion actual/expected values.
  console.error("Competitor sync failed:", error instanceof Error && error.name !== "AssertionError" && /^[\w ():\-]+$/.test(error.message) ? error.message : "validation or readback assertion failed");
  process.exitCode = 1;
}
