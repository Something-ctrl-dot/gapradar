import { createClient } from "@supabase/supabase-js";

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

async function test() {
  console.log("Testing database integration...");
  
  const { error: err1 } = await supabase.from('reviews').upsert({ review_id: 'test-1', brand: 'Test', product: 'Test', review_text: 'Test', rating: 5, date: '2025-01-01', source: 'SYNTHETIC_SAMPLE', language: 'en' });
  if (err1) throw err1;
  console.log("✓ Inserted review");

  const { data: run, error: err2 } = await supabase.from('analysis_runs').insert({ provider: 'test', model: 'test', total_reviews: 1, status: 'pending' }).select().single();
  if (err2) throw err2;
  console.log("✓ Created analysis run");

  const { error: err3 } = await supabase.from('classifications').insert({ review_id: 'test-1', run_id: run.id, sentiment: 'positive', type: 'praise', theme: 'taste', severity: null, confidence: 1.0, evidence_quote: 'Test', rationale: 'Test', provider: 'test', model: 'test' });
  if (err3) throw err3;
  console.log("✓ Inserted classification");

  const { error: err4 } = await supabase.from('manual_labels').insert({ review_id: 'test-1', labeler_id: 'test', sentiment: 'positive', type: 'praise', theme: 'taste', severity: null });
  if (err4) throw err4;
  console.log("✓ Inserted manual label");

  const { error: err5 } = await supabase.from('analysis_cache').upsert({ cache_key: 'test-key', result: { test: true }, provider: 'test', model: 'test' });
  if (err5) throw err5;
  console.log("✓ Inserted cache");

  await supabase.from('manual_labels').delete().eq('review_id', 'test-1');
  await supabase.from('classifications').delete().eq('review_id', 'test-1');
  await supabase.from('analysis_cache').delete().eq('cache_key', 'test-key');
  await supabase.from('analysis_runs').delete().eq('id', run.id);
  await supabase.from('reviews').delete().eq('review_id', 'test-1');
  
  console.log("✓ All tests passed and cleaned up.");
}

test().catch(console.error);
