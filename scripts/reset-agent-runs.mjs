import { createClient } from "@supabase/supabase-js";
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

async function reset() {
  const { error } = await supabase.from('agent_runs').delete().neq('status', 'impossible');
  if (error) console.error("Error resetting:", error);
  else console.log("Agent runs table cleared successfully.");
}
reset();
