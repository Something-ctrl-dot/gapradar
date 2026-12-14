import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { databaseStore, runPipeline } from './competitor-pipeline.mjs';

try {
  const [mode, ...extra] = process.argv.slice(2);
  if (extra.length || !['check', 'run', 'run-ai'].includes(mode)) throw new Error('Invalid mode');
  const url = new URL(process.env.SUPABASE_URL || '');
  if (url.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname) || url.username || url.password || url.search || url.hash || url.port || url.pathname !== '/' || !process.env.SUPABASE_SECRET_KEY) throw new Error('Invalid database configuration');
  const db = createClient(url.origin, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: (input, init) => fetch(input, { ...init, redirect: 'error', signal: AbortSignal.timeout(20000) }) } });
  const generate = async () => {
    // Reuse the existing validated AI generator; only pass its required variables.
    const { stdout } = await promisify(execFile)(process.execPath, ['--experimental-strip-types', fileURLToPath(new URL('./competitor-report.mjs', import.meta.url)), 'live'], { env: { ENABLE_LIVE_AI: process.env.ENABLE_LIVE_AI, GROQ_API_KEY: process.env.GROQ_API_KEY, GROQ_MODEL: process.env.GROQ_MODEL || 'openai/gpt-oss-20b' }, timeout: 45000, maxBuffer: 262144 });
    return JSON.parse(stdout);
  };
  const result = await runPipeline({ store: databaseStore(db), mode, env: process.env, generate });
  console.log(JSON.stringify(result, null, 2));
  if (result.needsReview) process.exitCode = 1;
} catch {
  console.error('Competitor pipeline stopped. Check mode, database access, canonical fixtures, configuration or pending delivery claims. Do not retry an ambiguous delivery.');
  process.exitCode = 1;
}
