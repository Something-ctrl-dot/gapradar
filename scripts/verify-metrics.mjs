import { createClient } from "@supabase/supabase-js";

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

async function verify() {
  // 1. Fetch latest run
  const { data: runs } = await supabase.from('analysis_runs').select('*').order('created_at', { ascending: false }).limit(1);
  if (!runs || runs.length === 0) return console.log("No runs found.");
  const run = runs[0];

  // 2. Fetch data
  const { data: reviews } = await supabase.from('reviews').select('*').limit(180);
  const { data: classifications } = await supabase.from('classifications').select('*').eq('run_id', run.id);

  const classMap = new Map(classifications.map(c => [c.review_id, c]));
  const data = reviews.map(r => ({ ...r, c: classMap.get(r.review_id) }));

  const total = data.length;
  const classified = data.filter(r => r.c).length;
  const coverage = (classified / total) * 100;

  console.log(`\n=== RUN METRICS ===`);
  console.log(`Run ID: ${run.id}`);
  console.log(`Provider: ${run.provider} | Model: ${run.model}`);
  console.log(`Total Reviews: ${total}`);
  console.log(`Classified: ${classified}`);
  console.log(`Coverage: ${coverage.toFixed(1)}%`);

  console.log(`\n=== BRAND METRICS ===`);
  const brands = ["Sample Brand A", "Sample Brand B", "Sample Brand C"];
  for (const b of brands) {
    const bData = data.filter(r => r.brand === b);
    const bClass = bData.filter(r => r.c);
    const avgRating = bData.reduce((sum, r) => sum + r.rating, 0) / bData.length;
    
    const pos = bClass.filter(r => r.c.sentiment === "positive").length;
    const neg = bClass.filter(r => r.c.sentiment === "negative").length;
    const comp = bClass.filter(r => r.c.type === "complaint").length;
    const wish = bClass.filter(r => r.c.type === "wish").length;

    console.log(`\n[${b}]`);
    console.log(`  Total: ${bData.length} | Classified: ${bClass.length} | Coverage: ${((bClass.length/bData.length)*100).toFixed(1)}%`);
    console.log(`  Avg Rating: ${avgRating.toFixed(2)}`);
    console.log(`  Sentiments (N=${bClass.length}): Pos: ${((pos/bClass.length)*100).toFixed(1)}% | Neg: ${((neg/bClass.length)*100).toFixed(1)}%`);
    console.log(`  Types (N=${bClass.length}): Complaint: ${((comp/bClass.length)*100).toFixed(1)}% | Wish: ${((wish/bClass.length)*100).toFixed(1)}%`);
    console.log(`  Unmet Needs (Complaints + Wishes): ${comp + wish}`);
  }
}

verify();
