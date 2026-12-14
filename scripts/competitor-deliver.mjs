import { homedir } from 'node:os';
import { join } from 'node:path';
import { readReport, slackPayload, notionPayload, deliveryStatus } from './competitor-delivery.mjs';

try {
  const [command, channel, ...rest] = process.argv.slice(2);
  if (!['preview', 'send', 'status'].includes(command) || !['slack', 'notion'].includes(channel) || !(rest.length === 0 || (rest.length === 2 && rest[0] === '--report' && rest[1]))) throw new Error('Usage: preview|send|status slack|notion [--report path]');
  const report = await readReport(rest[1]);
  const dir = join(homedir(), '.gapradar-competitor-watch', 'deliveries');
  if (command === 'preview') {
    // Preview needs neither credentials nor actual parent page ID.
    const payload = channel === 'slack' ? slackPayload(report) : notionPayload(report, '00000000-0000-0000-0000-000000000000');
    console.log(JSON.stringify({ mode: 'preview_only', channel, reportId: report.reportId, networkCalls: 0, payload }, null, 2));
  } else if (command === 'status') console.log(JSON.stringify(await deliveryStatus(dir, channel, report), null, 2));
  else {
    // Legacy local sends would bypass the shared database claim.
    console.error('Local delivery disabled. Use competitor-run.mjs check or the authorised database-backed pipeline.');
    process.exitCode = 1;
  }
} catch {
  // Do not log credential values, response bodies, URLs or arbitrary input text.
  console.error('Competitor delivery stopped. Check command, canonical report, delivery flag, credentials, or local journal. Do not retry an ambiguous attempt before checking the destination.');
  process.exitCode = 1;
}
