import { createClient } from "@supabase/supabase-js";
const supabaseAnon = createClient(process.env.SUPABASE_URL, "public-anon-key-placeholder");

async function testAccess() {
  const { data, error } = await supabaseAnon.from('agent_runs').select('*').limit(1);
  if (error || (data && data.length === 0)) console.log("✓ Access to agent_runs denied for anonymous (RLS active).");
  else console.log("✗ SECURITY ISSUE: Anonymous access to agent_runs succeeded!");
}
testAccess();
