import { createClient } from "@supabase/supabase-js";
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

async function run() {
  const { data: reports } = await supabase.from('gap_reports').select('*').order('created_at', { ascending: false }).limit(1);
  if (!reports?.length) return console.log("No gap reports found.");
  const report = reports[0];
  const theme = "freshness";

  console.log(`Triggering workflow for Gap Report ${report.id} | Theme: ${theme}`);
  const res = await fetch("http://localhost:3000/api/agents", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ gapReportId: report.id, theme })
  });
  const data = await res.json();
  if (data.error) return console.error("Error:", data.error);

  console.log("\n=== RUN ID (copy this for approval) ===");
  console.log(data.runId || data.id);
  console.log("\n=== STAGE / STATUS ===");
  console.log(`stage=${data.stage} status=${data.status || data.stage} approval=${data.approvalStatus || data.approval_status || 'blocked'}`);

  console.log("\n=== ANALYST OUTPUT ===");
  console.log(JSON.stringify(data.analyst_output || data.analystOutput, null, 2));

  console.log("\n=== ORIGINAL STRATEGIST OUTPUT ===");
  console.log(JSON.stringify(data.original_strategist_output || data.originalStrategistOutput, null, 2));

  if (data.critic1_output || data.critic1Output) {
    console.log("\n=== CRITIC 1 OUTPUT ===");
    console.log(JSON.stringify(data.critic1_output || data.critic1Output, null, 2));
  }

  if (data.revised_strategist_output || data.revisedStrategistOutput) {
    console.log("\n=== REVISED STRATEGIST OUTPUT ===");
    console.log(JSON.stringify(data.revised_strategist_output || data.revisedStrategistOutput, null, 2));
  }

  if (data.critic2_output || data.critic2Output) {
    console.log("\n=== CRITIC 2 OUTPUT ===");
    console.log(JSON.stringify(data.critic2_output || data.critic2Output, null, 2));
  }
}
run();
