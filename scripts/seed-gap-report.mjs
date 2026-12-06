import { createClient } from "@supabase/supabase-js";

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

async function seed() {
  const { data: runs } = await supabase.from('analysis_runs').select('*').order('created_at', { ascending: false }).limit(1);
  if (!runs || runs.length === 0) return console.log("No analysis runs found.");
  const run = runs[0];

  const target_brand = "Sample Brand A";
  const theme = "freshness";
  const weights = { frequency: 30, frustration: 25, competitor: 25, brandFit: 20 };
  
  const results = [
    {
      theme: theme,
      finalScore: 49.81,
      freq: { score: 5.0 },
      frust: { score: 63.22 },
      comp: { score: 50.0 },
      fitScore: 100,
      suff: { valid: true, reasons: [] },
      priority: "Low"
    }
  ];
  
  const brand_fit = {
    [theme]: { needs: true, positioning: true, operations: true, commercial: true, rationale: "User assessment" }
  };

  const { data: report, error } = await supabase.from('gap_reports').insert({
    run_id: run.id,
    target_brand,
    weights,
    brand_fit,
    results
  }).select().single();

  if (error) console.error("Error seeding gap report:", error);
  else console.log(`Successfully created gap report: ${report.id}`);
}

seed();
