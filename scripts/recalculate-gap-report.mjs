import { createClient } from "@supabase/supabase-js";
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

async function run() {
  const { data: runs } = await supabase.from('analysis_runs').select('*').order('created_at', { ascending: false }).limit(1);
  const run = runs[0];
  const { data: reviews } = await supabase.from('reviews').select('*').limit(180);
  const { data: classes } = await supabase.from('classifications').select('*').eq('run_id', run.id);
  const classMap = new Map(classes.map(c => [c.review_id, c]));
  const data = reviews.map(r => ({ review_id: r.review_id, brand: r.brand, language: r.language, review_text: r.review_text, rating: r.rating, classification: classMap.get(r.review_id) || null }));

  // Import scoring logic from compiled paths via tsx
  const { calculateGapScores } = await import("../src/lib/gaps/scoring.ts");
  const target = "Sample Brand A";
  const brands = ["Sample Brand A", "Sample Brand B", "Sample Brand C"];
  const theme = "freshness";
  const weights = { frequency: 30, frustration: 25, competitor: 25, brandFit: 20 };
  const fit = { needs: true, positioning: true, operations: true, commercial: true, rationale: "Recalculated with valid classifications only" };

  const result = calculateGapScores(theme, data, target, brands, weights, fit);
  console.log("Recalculated Freshness Gap:", JSON.stringify(result, null, 2));

  const { data: report, error } = await supabase.from('gap_reports').insert({
    run_id: run.id,
    target_brand: target,
    weights,
    brand_fit: { [theme]: fit },
    results: [result]
  }).select().single();

  if (error) console.error("Error saving report:", error);
  else console.log(`New gap report saved: ${report.id}`);
}
run();
