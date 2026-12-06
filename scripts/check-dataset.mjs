import { createClient } from "@supabase/supabase-js";
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

async function check() {
  const [enRes, hiRes, hiEnRes] = await Promise.all([
    supabase.from('reviews').select('review_id, language').eq('language', 'en').limit(34),
    supabase.from('reviews').select('review_id, language').eq('language', 'hi').limit(33),
    supabase.from('reviews').select('review_id, language').eq('language', 'hinglish').limit(33)
  ]);

  const data = [...(enRes.data || []), ...(hiRes.data || []), ...(hiEnRes.data || [])];
  
  const counts = { en: 0, hi: 0, hinglish: 0 };
  const ids = new Set();
  let duplicateIds = 0;

  for (const r of data) {
    if (ids.has(r.review_id)) duplicateIds++;
    ids.add(r.review_id);
    if (counts[r.language] !== undefined) counts[r.language]++;
  }

  console.log(`Total reviews checked: ${data.length}`);
  console.log(`English: ${counts.en}, Hindi: ${counts.hi}, Hinglish: ${counts.hinglish}`);
  console.log(`Unique IDs: ${ids.size} (Duplicates: ${duplicateIds})`);
}

check();
