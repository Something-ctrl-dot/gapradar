import { createClient } from "@supabase/supabase-js";
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

const runId = process.argv[2];
if (!runId) process.exit(1);

const { data: run } = await sb.from('agent_runs').select('*').eq('id', runId).single();
console.log(JSON.stringify({
  run_id: run.id,
  stage: run.stage,
  status: run.status,
  has_analyst: !!run.analyst_output,
  has_original_strategist: !!run.original_strategist_output,
  has_critic1: !!run.critic1_output,
  has_revised_strategist: !!run.revised_strategist_output,
  has_critic2: !!run.critic2_output,
  analyst_provider: run.analyst_provider,
  strategist_provider: run.strategist_provider
}, null, 2));
