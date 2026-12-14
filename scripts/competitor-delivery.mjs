import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, stat, link, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { collectFixture, fixtureBatch } from '../src/lib/competitors/collection.ts';
import { detectCompetitorChanges } from '../src/lib/competitors/change-detection.ts';
import { baselineStrategicReport, buildStrategicReport } from '../src/lib/competitors/strategic-report.ts';

const history = () => detectCompetitorChanges([collectFixture(fixtureBatch(1)), collectFixture(fixtureBatch(2))]);
const sha = text => createHash('sha256').update(text).digest('hex');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const channelOK = c => ['slack', 'notion'].includes(c);
export function canonicalReport(raw) {
  const h = history();
  if (raw === undefined) return baselineStrategicReport(h);
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.actions)) throw new Error('Invalid report');
  let expected;
  if (raw.method === 'deterministic_baseline') expected = baselineStrategicReport(h);
  else if (raw.method === 'ai_prioritised' && ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'].includes(raw.model)) {
    expected = buildStrategicReport(h, { orderedActionIds: raw.actions.map(a => a?.id) }, { method: 'ai_prioritised', provider: 'groq', model: raw.model, aiCalls: 1 });
  } else throw new Error('Unsupported report method');
  if (!isDeepStrictEqual(raw, expected)) throw new Error('Report does not match canonical synthetic history');
  return expected;
}
export async function readReport(path) {
  if (!path) return canonicalReport();
  const info = await stat(path);
  if (!info.isFile() || info.size > 262144) throw new Error('Invalid report file');
  return canonicalReport(JSON.parse(await readFile(path, 'utf8')));
}
const label = id => id.replaceAll('-', ' ');
function value(field, v) {
  if (v === null) return 'Not recorded';
  return field.endsWith('Paise') && typeof v === 'number' ? `INR ${(v / 100).toFixed(2)}` : String(v);
}
function reportLines(report) {
  const header = [
    'GapRadar — Competitor Watch | SYNTHETIC TEST DATA ONLY',
    'Not live competitor prices or observed customer behaviour. Human review required before action.',
    `Method: ${report.method}; provider: ${report.provider ?? 'none'}; model: ${report.model ?? 'none'}.`,
    `Report ID: ${report.reportId}`,
    `Basis: ${report.runIds.length} synthetic snapshots, ${report.comparisons} comparison(s), ${report.counts.changes} changed fields, ${report.counts.knowledgeChanges} information-status change(s).`,
    'Field counts are not separate price cuts or unique products.',
  ];
  const facts = report.facts.map(f => `${label(f.entityId)} | ${f.field}: ${value(f.field, f.before)} → ${value(f.field, f.after)}${f.percentChange === null ? '' : ` (${f.percentChange}%)`}.`);
  const actions = report.actions.map(a => `${a.priority}. ${a.title} — ${label(a.entityId)}\nExperiment: ${a.experiment}\nMeasure: ${a.kpi}\nRisk: ${a.risk}`);
  const evidence = report.facts.map(f => `Event ${f.id}\nEarlier: ${f.previousEvidence ?? 'Not recorded'}\nLater: ${f.currentEvidence ?? 'Not recorded'}`);
  return { header, facts, actions, evidence, limitations: report.limitations };
}
export function slackPayload(raw) {
  const r = canonicalReport(raw), lines = reportLines(r);
  // Plain text; avoid mentions, link unfurls and interpretation of untrusted markup.
  const text = [...lines.header, '', 'Changes:', ...lines.facts, '', 'Next investigations:', ...lines.actions, '', 'Evidence: full report ID above; fixture references:', ...new Set(r.actions.flatMap(a => a.evidence)), '', 'Unknown stock is not a stockout; a changed fingerprint does not establish meaning. No real business impact demonstrated.'].join('\n');
  if (text.length > 39000) throw new Error('Slack payload too large');
  return { text, mrkdwn: false, unfurl_links: false, unfurl_media: false };
}
export function pageId(raw) {
  const s = (raw ?? '').trim();
  if (uuid.test(s)) return s.toLowerCase();
  if (/^[0-9a-f]{32}$/i.test(s)) return `${s.slice(0,8)}-${s.slice(8,12)}-${s.slice(12,16)}-${s.slice(16,20)}-${s.slice(20)}`.toLowerCase();
  throw new Error('Notion parent page ID is missing or invalid');
}
const rich = content => [{ type: 'text', text: { content } }];
const paragraph = content => ({ object: 'block', type: 'paragraph', paragraph: { rich_text: rich(content) } });
const heading = content => ({ object: 'block', type: 'heading_2', heading_2: { rich_text: rich(content) } });
export function notionPayload(raw, parent) {
  const report = canonicalReport(raw), lines = reportLines(report);
  const sections = [ ...lines.header.map(paragraph), heading('Recorded changes'), ...lines.facts.map(paragraph), heading('Recommended investigations'), ...lines.actions.map(paragraph), heading('Evidence references (synthetic fixtures)'), ...lines.evidence.map(paragraph), heading('Limitations'), ...lines.limitations.map(paragraph) ];
  if (sections.length > 100 || sections.some(b => b[b.type].rich_text.some(t => t.text.content.length > 2000))) throw new Error('Notion payload too large');
  return { parent: { type: 'page_id', page_id: pageId(parent) }, properties: { title: { type: 'title', title: rich(`GapRadar synthetic report — ${report.reportId.slice(0,12)}`) } }, children: sections };
}
export function deliveryConfig(channel, env) {
  if (env.ENABLE_COMPETITOR_DELIVERY !== 'true') throw new Error('External delivery disabled');
  if (channel === 'slack') {
    const url = env.COMPETITOR_SLACK_WEBHOOK_URL ?? '';
    if (!/^https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9]+\/[A-Za-z0-9]+\/[A-Za-z0-9_-]+$/.test(url)) throw new Error('Slack webhook missing or invalid');
    return { url, headers: { 'Content-Type': 'application/json' } };
  }
  if (channel === 'notion') {
    const token = env.COMPETITOR_NOTION_TOKEN ?? '';
    if (!/^[A-Za-z0-9_-]{20,500}$/.test(token)) throw new Error('Notion token missing or invalid');
    return { url: 'https://api.notion.com/v1/pages', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, 'Notion-Version': '2026-03-11' }, parent: pageId(env.COMPETITOR_NOTION_PARENT_PAGE_ID) };
  }
  throw new Error('Unsupported channel');
}
function ledgerPath(dir, channel, report) {
  if (!channelOK(channel)) throw new Error('Unsupported channel');
  // One attempt per channel and snapshot set, even if AI changes the ordering.
  return join(dir, `${channel}-${sha(JSON.stringify(report.runIds))}.json`);
}
async function readEntry(path) {
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return null; throw new Error('Delivery journal unreadable; reconcile manually'); }
}
export async function deliveryStatus(dir, channel, raw) {
  const report = canonicalReport(raw);
  const entry = await readEntry(ledgerPath(dir, channel, report));
  return entry ? { channel, state: entry.state, reportId: entry.reportId, httpStatus: entry.httpStatus ?? null } : { channel, state: 'not_attempted', reportId: report.reportId };
}
export async function sendReport({ dir, channel, raw, env, transport = fetch }) {
  const report = canonicalReport(raw);
  const config = deliveryConfig(channel, env);
  const body = channel === 'slack' ? slackPayload(report) : notionPayload(report, config.parent);
  const path = ledgerPath(dir, channel, report);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const entry = { channel, reportId: report.reportId, runIds: report.runIds, state: 'pending', attemptedAt: new Date().toISOString() };
  // Publish a complete claim atomically; concurrent readers never see partial JSON.
  const claim = `${path}.${randomUUID()}.claim`;
  await writeFile(claim, JSON.stringify(entry), { flag: 'wx', mode: 0o600 });
  try { await link(claim, path); }
  catch (e) {
    if (e.code !== 'EEXIST') throw e;
    // A pending, failed, uncertain or successful attempt always blocks replay.
    const previous = await deliveryStatus(dir, channel, report);
    return { ...previous, result: 'replay_blocked', networkCalls: 0 };
  } finally { await unlink(claim); }
  let state = 'uncertain', httpStatus = null;
  try {
    const res = await transport(config.url, { method: 'POST', headers: config.headers, body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(20000) });
    httpStatus = res.status;
    if (!res.ok) state = res.status >= 500 ? 'uncertain' : 'failed';
    else if (channel === 'slack') state = res.status === 200 && (await res.text()).trim() === 'ok' ? 'delivered' : 'uncertain';
    else { const data = await res.json(); state = data?.object === 'page' && typeof data.id === 'string' && uuid.test(data.id) ? 'delivered' : 'uncertain'; }
  } catch { /* Transport outcome may be ambiguous. Never automatically retry. */ }
  const final = { ...entry, state, httpStatus, finishedAt: new Date().toISOString() };
  // Retain pending if an interruption prevents recording the final outcome.
  const temp = `${path}.${randomUUID()}.tmp`;
  await writeFile(temp, JSON.stringify(final), { flag: 'wx', mode: 0o600 });
  await rename(temp, path);
  return { channel, reportId: report.reportId, state, httpStatus, result: 'attempted', networkCalls: 1 };
}
