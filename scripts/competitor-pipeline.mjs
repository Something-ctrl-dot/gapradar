import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collectFixture, fixtureBatch } from '../src/lib/competitors/collection.ts';
import { canonicalReport, deliveryConfig, sendReport } from './competitor-delivery.mjs';

const channels = ['slack', 'notion'];
const fixtures = () => [collectFixture(fixtureBatch(1)), collectFixture(fixtureBatch(2))];
const states = ['pending', 'delivered', 'failed', 'uncertain'];
const fail = () => { throw new Error('Pipeline validation failed'); };
function verifyRuns(rows, expected) {
  if (!Array.isArray(rows) || rows.length !== expected.length) fail();
  for (const run of expected) {
    const { contentHash, ...payload } = run;
    const saved = rows.find(r => r.run_id === run.runId);
    if (!saved || saved.provenance !== 'SYNTHETIC_TEST_DATA' || saved.content_hash !== contentHash || !isDeepStrictEqual(saved.payload, payload)) fail();
  }
}
function verifyLedger(rows, ids) {
  if (!Array.isArray(rows) || rows.length > channels.length || new Set(rows.map(r => r.channel)).size !== rows.length) fail();
  for (const r of rows) {
    if (!channels.includes(r.channel) || r.earlier_run_id !== ids[0] || r.later_run_id !== ids[1] || !states.includes(r.state) || !/^[a-f0-9]{64}$/.test(r.report_id)) fail();
    if (r.state === 'delivered' && (r.channel === 'slack' ? r.http_status !== 200 : !(Number.isInteger(r.http_status) && r.http_status >= 200 && r.http_status <= 299))) fail();
  }
  return rows;
}
const summarize = r => ({ channel: r.channel, state: r.state, reportId: r.report_id, httpStatus: r.http_status ?? null, result: 'existing_claim', networkCalls: 0 });

// Service-role SELECT + narrowly scoped RPCs only. No direct table mutation.
export function databaseStore(db) {
  const checked = result => { if (result.error) fail(); return result.data; };
  return {
    async loadRuns(ids) { return checked(await db.from('competitor_collection_runs').select('run_id,provenance,content_hash,payload').in('run_id', ids)); },
    async list(ids) { return checked(await db.from('competitor_delivery_ledger').select('channel,earlier_run_id,later_run_id,report_id,state,http_status').eq('earlier_run_id', ids[0]).eq('later_run_id', ids[1])); },
    async claim(args) { return checked(await db.rpc('competitor_claim_delivery', args)); },
    async finish(args) { return checked(await db.rpc('competitor_finish_delivery', args)); },
  };
}

export async function runPipeline({ store, mode = 'check', env = {}, generate, transport = fetch }) {
  if (!['check', 'run', 'run-ai'].includes(mode)) fail();
  if (mode !== 'check' && (env.ENABLE_COMPETITOR_AUTOMATION !== 'true' || env.ENABLE_COMPETITOR_DELIVERY !== 'true')) fail();
  const expected = fixtures(), ids = expected.map(r => r.runId);
  verifyRuns(await store.loadRuns(ids), expected);
  const baseline = canonicalReport();
  if (!isDeepStrictEqual(baseline.runIds, ids)) fail();
  const existing = verifyLedger(await store.list(ids), ids);
  const results = existing.map(summarize);
  const missing = channels.filter(c => !existing.some(r => r.channel === c));
  let aiCalls = 0;
  const summary = () => ({ mode, provenance: 'SYNTHETIC_TEST_DATA', verifiedSnapshots: expected.length, changes: baseline.counts, aiCalls, competitorWebsiteCalls: 0, deliveryCalls: results.reduce((n, r) => n + r.networkCalls, 0), needsReview: results.some(r => ['failed', 'uncertain', 'pending'].includes(r.state)), channels: results.sort((a,b) => a.channel.localeCompare(b.channel)) });
  if (mode === 'check') {
    for (const channel of missing) results.push({ channel, state: 'not_attempted', result: 'check_only', networkCalls: 0 });
    return summary();
  }
  if (!missing.length) return summary();
  // Stop on any unresolved historical outcome rather than deliver an inconsistent batch.
  if (existing.some(r => r.state !== 'delivered')) return summary();
  if (!baseline.facts.length) return summary();
  // Validate configuration before any paid/quota-limited generation or claim.
  for (const channel of missing) deliveryConfig(channel, env);
  let report = baseline;
  if (mode === 'run-ai') {
    if (env.ENABLE_LIVE_AI !== 'true' || !env.GROQ_API_KEY || typeof generate !== 'function') fail();
    report = canonicalReport(await generate());
    if (report.method !== 'ai_prioritised') fail();
    aiCalls = 1;
  }
  for (const channel of missing) {
    const args = { p_channel: channel, p_run_ids: ids, p_report_id: report.reportId, p_claim_id: randomUUID() };
    const claim = await store.claim(args);
    if (claim === 'replay_blocked') {
      const row = verifyLedger(await store.list(ids), ids).find(r => r.channel === channel);
      if (!row) fail();
      results.push(summarize(row));
      if (row.state !== 'delivered') break;
      continue;
    }
    if (claim !== 'claimed') fail();
    // Database claim is authoritative. A private transient journal reuses the tested Day 6 transport.
    // Any interruption leaves a durable pending claim; it must not be retried automatically.
    const dir = await mkdtemp(join(tmpdir(), 'gapradar-delivery-'));
    try {
      const sent = await sendReport({ dir, channel, raw: report, env, transport });
      if (sent.result !== 'attempted' || sent.networkCalls !== 1 || !['delivered','failed','uncertain'].includes(sent.state)) fail();
      const finish = await store.finish({ ...args, p_state: sent.state, p_http_status: sent.httpStatus });
      if (finish !== 'recorded') fail();
      results.push(sent);
      if (sent.state !== 'delivered') break;
    } finally { await rm(dir, { recursive: true, force: true }); }
  }
  return summary();
}
