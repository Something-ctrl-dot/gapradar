import { createClient } from "@supabase/supabase-js";

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

async function run() {
  const { data: reports } = await supabase.from('gap_reports').select('*').order('created_at', { ascending: false }).limit(1);
  if (!reports || reports.length === 0) return console.log("No saved gap reports found. Run a report in the UI first.");

  const report = reports[0];
  const theme = "freshness";

  console.log(`Triggering API for Gap Report ${report.id} | Theme: ${theme}...`);

  try {
    const res = await fetch("http://localhost:3000/api/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gapReportId: report.id, theme })
    });

    const data = await res.json();
    if (data.error) {
      console.error("Workflow Error:", data.error);
    } else {
      // Handle both LangGraph state (camelCase) and Supabase DB row (snake_case)
      const analyst = data.analystOutput || data.analyst_output;
      const strategist = data.strategistOutput || data.strategist_output;
      const status = data.stage || data.status;

      console.log("\n=== ANALYST OUTPUT ===");
      console.log(JSON.stringify(analyst, null, 2));
      
      console.log("\n=== STRATEGIST OUTPUT ===");
      console.log(JSON.stringify(strategist, null, 2));
      
      console.log(`\nWorkflow completed. Status: ${status}`);
    }
  } catch (err) {
    console.error("Fetch Error:", err.message);
  }
}

run();
