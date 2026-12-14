import test from 'node:test';
import assert from 'node:assert/strict';
import { collectFixture, fixtureBatch } from '../src/lib/competitors/collection.ts';
import { detectCompetitorChanges } from '../src/lib/competitors/change-detection.ts';
import { buildStrategicActions, buildStrategicReport } from '../src/lib/competitors/strategic-report.ts';
import { canonicalReport } from './competitor-delivery.mjs';
import { runPipeline, databaseStore } from './competitor-pipeline.mjs';

const runs = [collectFixture(fixtureBatch(1)), collectFixture(fixtureBatch(2))];
const ids = runs.map(r => r.runId);
const report = canonicalReport();
const history = detectCompetitorChanges(runs);
const ai = buildStrategicReport(history, { orderedActionIds: buildStrategicActions(history).map(a => a.id).reverse() }, { method: 'ai_prioritised', provider: 'groq', model: 'openai/gpt-oss-20b', aiCalls: 1 });
const env = { ENABLE_COMPETITOR_AUTOMATION: 'true', ENABLE_COMPETITOR_DELIVERY: 'true', ENABLE_LIVE_AI: 'true', GROQ_API_KEY: 'fake', COMPETITOR_SLACK_WEBHOOK_URL: 'https://hooks.slack.com/services/TEST/TEST/test', COMPETITOR_NOTION_TOKEN: 'test_token_12345678901234567890', COMPETITOR_NOTION_PARENT_PAGE_ID: '1234567890abcdef1234567890abcdef' };
const row = (channel, state = 'delivered', reportId = report.reportId) => ({ channel, earlier_run_id: ids[0], later_run_id: ids[1], report_id: reportId, state, http_status: state === 'delivered' ? 200 : state === 'failed' ? 404 : null });
function mock(initial = []) {
  const rows = structuredClone(initial), counts = { claim: 0, finish: 0, send: 0, ai: 0 };
  const snapshots = structuredClone(runs).map(({contentHash, ...payload}) => ({ run_id: payload.runId, provenance: payload.provenance, content_hash: contentHash, payload }));
  const store = {
    async loadRuns() { return structuredClone(snapshots); },
    async list() { return structuredClone(rows); },
    async claim(a) { counts.claim++; assert.deepEqual(a.p_run_ids, ids); if (rows.some(r => r.channel === a.p_channel)) return 'replay_blocked'; rows.push({...row(a.p_channel, 'pending', a.p_report_id), claim_id: a.p_claim_id}); return 'claimed'; },
    async finish(a) { counts.finish++; const r = rows.find(r => r.channel === a.p_channel); assert.equal(r.state, 'pending'); assert.equal(r.claim_id, a.p_claim_id); assert.equal(r.report_id, a.p_report_id); r.state = a.p_state; r.http_status = a.p_http_status; return 'recorded'; },
  };
  const transport = async url => { counts.send++; return url.includes('slack.com') ? new Response('ok') : Response.json({object:'page', id:'12345678-1234-1234-1234-123456789012'}); };
  const generate = async () => { counts.ai++; return ai; };
  return { store, rows, snapshots, counts, options: { store, env, transport, generate } };
}

test('reconciled historical report blocks both channels, even in AI mode', async () => { const m = mock([row('slack','delivered',ai.reportId),row('notion','delivered',ai.reportId)]); const r = await runPipeline({...m.options, mode:'run-ai'}); assert.equal(r.deliveryCalls,0); assert.equal(r.aiCalls,0); assert.equal(r.needsReview,false); assert.deepEqual(m.counts,{claim:0,finish:0,send:0,ai:0}); });
test('check is read-only even when both channels are missing', async () => { const m = mock(); const r = await runPipeline({...m.options,mode:'check',env:{}}); assert.deepEqual(r.channels.map(c=>c.state),['not_attempted','not_attempted']); assert.deepEqual(m.counts,{claim:0,finish:0,send:0,ai:0}); });
test('explicit delivery and automation flags required', async () => { const m = mock(); await assert.rejects(runPipeline({...m.options,mode:'run',env:{...env,ENABLE_COMPETITOR_AUTOMATION:'false'}})); await assert.rejects(runPipeline({...m.options,mode:'run',env:{...env,ENABLE_COMPETITOR_DELIVERY:'false'}})); assert.equal(m.counts.claim,0); });
test('missing or tampered stored snapshots fail closed', async () => { const m = mock(); m.snapshots[0].payload.prices[0].promotion='tampered'; await assert.rejects(runPipeline({...m.options,mode:'run'})); m.snapshots.pop(); await assert.rejects(runPipeline({...m.options,mode:'check'})); assert.equal(m.counts.send,0); });
test('malformed ledger fails closed', async () => { const m = mock([row('slack'),row('slack')]); await assert.rejects(runPipeline({...m.options,mode:'run'})); assert.equal(m.counts.send,0); });
test('baseline mode claims both channels and persists confirmed results', async () => { const m = mock(); const r = await runPipeline({...m.options,mode:'run'}); assert.equal(r.deliveryCalls,2); assert.equal(r.aiCalls,0); assert.equal(r.needsReview,false); assert.equal(m.counts.finish,2); assert.ok(m.rows.every(r=>r.state==='delivered'&&r.report_id===report.reportId)); });
test('AI mode generates once and sends only missing channel', async () => { const m = mock([row('slack')]); const r = await runPipeline({...m.options,mode:'run-ai'}); assert.equal(r.aiCalls,1); assert.equal(r.deliveryCalls,1); assert.equal(m.counts.ai,1); assert.equal(m.rows.find(r=>r.channel==='notion').report_id,ai.reportId); });
test('bad credentials detected before generation or claims', async () => { const m = mock(); await assert.rejects(runPipeline({...m.options,mode:'run-ai',env:{...env,COMPETITOR_NOTION_TOKEN:''}})); assert.deepEqual(m.counts,{claim:0,finish:0,send:0,ai:0}); });
test('invalid AI report rejected before claiming', async () => { const m = mock(); await assert.rejects(runPipeline({...m.options,mode:'run-ai',generate:async()=>({...ai,reportId:'0'.repeat(64)})})); assert.equal(m.counts.claim,0); });
for (const state of ['pending','failed','uncertain']) test(`existing ${state} blocks new sends`, async () => { const m = mock([row('slack',state)]); const r = await runPipeline({...m.options,mode:'run-ai'}); assert.equal(r.needsReview,true); assert.deepEqual(m.counts,{claim:0,finish:0,send:0,ai:0}); });
test('HTTP failure recorded and batch halted; subsequent runs do not retry', async () => { const m = mock(); const r = await runPipeline({...m.options,mode:'run',transport:async()=>new Response('error',{status:404})}); assert.equal(r.needsReview,true); assert.equal(r.deliveryCalls,1); assert.equal(m.rows[0].state,'failed'); assert.equal((await runPipeline({...m.options,mode:'run'})).deliveryCalls,0); });
test('network uncertainty persisted without retry', async () => { const m = mock(); const r = await runPipeline({...m.options,mode:'run',transport:async()=>{throw new Error('timeout');}}); assert.equal(r.needsReview,true); assert.equal(m.rows[0].state,'uncertain'); assert.equal(m.rows[0].http_status,null); });
test('claim database error prevents HTTP', async () => { const m = mock(); m.store.claim=async()=>{throw new Error('database unavailable');}; await assert.rejects(runPipeline({...m.options,mode:'run'})); assert.equal(m.counts.send,0); });
test('finish failure leaves a blocking pending claim', async () => { const m = mock(); m.store.finish=async()=>{throw new Error('database unavailable');}; await assert.rejects(runPipeline({...m.options,mode:'run'})); assert.equal(m.rows[0].state,'pending'); assert.equal((await runPipeline({...m.options,mode:'run'})).deliveryCalls,0); assert.equal(m.counts.send,1); });
test('concurrent independent pipelines send at most once per channel with atomic mocked claims', async () => { const m = mock(); await Promise.all([runPipeline({...m.options,mode:'run'}),runPipeline({...m.options,mode:'run'})]); assert.equal(m.counts.send,2); assert.equal(m.rows.length,2); assert.ok(m.rows.every(r=>r.state==='delivered')); });
test('database adapter uses only the two restricted RPC names and propagates errors', async () => { const calls=[]; const s=databaseStore({rpc:async(name,args)=>{calls.push([name,args]);return {data:'claimed',error:null};}}); assert.equal(await s.claim({p_channel:'slack'}),'claimed'); await s.finish({p_channel:'slack'}); assert.deepEqual(calls.map(c=>c[0]),['competitor_claim_delivery','competitor_finish_delivery']); await assert.rejects(databaseStore({rpc:async()=>({error:{code:'42501'}})}).claim({})); });
