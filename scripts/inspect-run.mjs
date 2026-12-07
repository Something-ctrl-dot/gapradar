import { createClient } from "@supabase/supabase-js";
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

const runId = process.argv[2];
if (!runId) {
  console.error("Usage: node inspect-run.mjs <run-id>");
  process.exit(1);
}

const { data, error } = await sb.from('agent_runs').select('*').eq('id', runId).single();
if (error || !data) {
  console.error("Not found:", error);
  process.exit(1);
}

console.log(JSON.stringify({
  id: data.id,
  stage: data.stage,
  status: data.status,
  revision_count: data.revision_count,
  approval_status: data.approval_status,
  has_analyst: !!data.analyst_output,
  has_original_strategist: !!data.original_strategist_output,
  has_critic1: !!data.critic1_output,
  has_revised_strategist: !!data.revised_strategist_output,
  has_critic2: !!data.critic2_output,
  critic1_verdict: data.critic1_output?.overall_verdict ?? null,
  critic1_issue_count: data.critic1_output?.issues?.length ?? 0,
  critic2_verdict: data.critic2_output?.overall_verdict ?? null,
  critic2_issue_count: data.critic2_output?.issues?.length ?? 0
}, null, 2));
