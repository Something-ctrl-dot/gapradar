import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runPipeline } from './competitor-pipeline.mjs';

const role = 'gapradar_competitor_cloud';
const host = 'aws-0-ap-northeast-1.pooler.supabase.com';

let dir;

try {
  const ref = process.env.COMPETITOR_CLOUD_PROJECT_REF;
  const password = process.env.COMPETITOR_CLOUD_DB_PASSWORD;
  const cert = process.env.COMPETITOR_CLOUD_SSL_CERT;

  if (!ref || !/^[a-z0-9]+$/.test(ref) ||
      !password || /[\r\n]/.test(password) || !cert) {
    throw new Error('Invalid cloud configuration');
  }

  const username = `${role}.${ref}`;

  dir = await mkdtemp(join(tmpdir(), 'gapradar-cloud-'));
  const passfile = join(dir, 'pgpass');
  const escaped = password.replace(/[\\:]/g, '\\$&');

  await writeFile(
    passfile,
    `${host}:5432:postgres:${username}:${escaped}\n`,
    { mode: 0o600, flag: 'wx' }
  );

  const sql = `
    BEGIN READ ONLY;
    SET LOCAL statement_timeout = '15s';

    SELECT jsonb_build_object(
      'currentUser', current_user,
      'sessionUser', session_user,
      'runs', (
        SELECT coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb)
        FROM (
          SELECT run_id, provenance, content_hash, payload
          FROM public.competitor_collection_runs
        ) r
      ),
      'ledger', (
        SELECT coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb)
        FROM (
          SELECT channel, earlier_run_id, later_run_id,
                 report_id, state, http_status
          FROM public.competitor_delivery_ledger
        ) l
      )
    );

    COMMIT;
  `;

  const { stdout } = await promisify(execFile)(
    'psql',
    ['-X', '-qAt', '-w', '-v', 'ON_ERROR_STOP=1',
     '-h', host, '-p', '5432', '-U', username,
     '-d', 'postgres', '-c', sql],
    {
      env: {
        PATH: process.env.PATH,
        PGPASSFILE: passfile,
        PGSSLMODE: 'verify-full',
        PGSSLROOTCERT: cert,
        PGGSSENCMODE: 'disable',
        PGCONNECT_TIMEOUT: '15',
        PGCLIENTENCODING: 'UTF8'
      },
      timeout: 45000,
      maxBuffer: 1048576
    }
  );

  const data = JSON.parse(stdout.trim());

  if (data.currentUser !== role ||
      data.sessionUser !== role) {
    throw new Error('Unexpected database identity');
  }

  const result = await runPipeline({
    mode: 'check',
    store: {
      loadRuns: async () => data.runs,
      list: async () => data.ledger
    }
  });

  console.log(JSON.stringify({
    databaseRole: role,
    sslMode: 'verify-full',
    ...result
  }, null, 2));

  if (result.needsReview ||
      result.channels.length !== 2 ||
      result.channels.some(c => c.state !== 'delivered')) {
    process.exitCode = 1;
  }

} catch {
  console.error('Restricted cloud verification failed.');
  process.exitCode = 1;
} finally {
  if (dir) await rm(dir, { recursive: true, force: true });
}
