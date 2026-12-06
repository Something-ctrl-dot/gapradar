import { createClient } from "@supabase/supabase-js";
import { CLASSIFICATION_SCHEMA } from "../src/lib/ai/schema.js";

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

async function audit() {
  const { data: runs, error: runErr } = await supabase.from('analysis_runs').select('*').limit(1);
  if (runErr || !runs || runs.length === 0) return console.log("No runs found or error:", runErr);
  
  const run = runs[0];
  
  const { data: classes, error: classErr } = await supabase.from('classifications').select('*').eq('run_id', run.id);
  if (classErr || !classes) return console.log("No classifications found or error:", classErr);

  const { data: reviews, error: revErr } = await supabase.from('reviews').select('review_id').limit(180);
  if (revErr || !reviews) return console.log("No reviews found or error:", revErr);

  let valid = 0;
  let invalid = 0;
  const invalidIds = [];

  for (const c of classes) {
    const res = CLASSIFICATION_SCHEMA.safeParse(c);
    if (res.success) valid++;
    else {
      invalid++;
      invalidIds.push(c.review_id);
    }
  }

  console.log(`Total Reviews: ${reviews.length}`);
  console.log(`Total Classifications: ${classes.length}`);
  console.log(`Valid Classifications: ${valid}`);
  console.log(`Invalid Classifications: ${invalid}`);
  if (invalid > 0) console.log(`Invalid IDs: ${invalidIds.join(', ')}`);
}
audit();
