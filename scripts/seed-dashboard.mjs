import { createClient } from "@supabase/supabase-js";

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

async function seed() {
  const { data: reviews } = await supabase.from('reviews').select('*').limit(15);
  if (!reviews || reviews.length === 0) return console.log("No reviews found to classify.");

  const { data: run, error: runErr } = await supabase.from('analysis_runs').insert({
    provider: 'gemini', model: 'gemini-3.5-flash-lite', status: 'completed', total_reviews: 180, completed_reviews: 15
  }).select().single();

  if (runErr) return console.error("Error creating run:", runErr);

  const classes = reviews.map((r, i) => ({
    review_id: r.review_id,
    run_id: run.id,
    sentiment: i % 3 === 0 ? "positive" : (i % 3 === 1 ? "negative" : "neutral"),
    type: i % 3 === 0 ? "praise" : (i % 3 === 1 ? "complaint" : "wish"),
    theme: i % 3 === 0 ? "taste" : (i % 3 === 1 ? "price" : "packaging"),
    severity: i % 3 === 1 ? "moderate" : null,
    confidence: 0.95,
    evidence_quote: r.review_text.substring(0, 10),
    rationale: "Mocked for UI verification.",
    provider: 'gemini',
    model: 'gemini-3.5-flash-lite'
  }));

  const { error: classErr } = await supabase.from('classifications').insert(classes);
  if (classErr) return console.error("Error creating classifications:", classErr);

  console.log(`Created 1 Analysis Run with ${classes.length} classifications.`);
}

seed();
