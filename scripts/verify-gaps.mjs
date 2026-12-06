import { createClient } from "@supabase/supabase-js";

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);

async function verify() {
  const { data: runs } = await supabase.from('analysis_runs').select('*').order('created_at', { ascending: false }).limit(1);
  const run = runs[0];
  const { data: reviews } = await supabase.from('reviews').select('*').limit(180);
  const { data: classes } = await supabase.from('classifications').select('*').eq('run_id', run.id);
  const classMap = new Map(classes.map(c => [c.review_id, c]));
  const data = reviews.map(r => ({ ...r, c: classMap.get(r.review_id) }));
  const brands = ["Sample Brand A", "Sample Brand B", "Sample Brand C"];
  const target = "Sample Brand A";
  const themes = ["taste", "price", "quantity", "packaging", "freshness", "nutrition", "ingredients", "availability", "texture", "convenience", "other"];

  console.log(`\n=== GAP CALCULATION (Target: ${target}) ===`);
  let eligibleTheme = null;

  for (const theme of themes) {
    let eligible = true;
    const comps = brands.filter(b => b !== target);
    
    const unmetAll = data.filter(r => r.c && r.c.theme === theme && (r.c.type === 'complaint' || r.c.type === 'wish'));
    const missingSev = unmetAll.filter(r => !r.c.severity).length;
    if (missingSev > 0) eligible = false;
    
    for (const c of comps) {
      const compRevs = data.filter(r => r.brand === c && r.c && r.c.theme === theme);
      const u = compRevs.filter(r => r.c.type === 'complaint' || r.c.type === 'wish').length;
      const p = compRevs.filter(r => r.c.type === 'praise').length;
      if ((u + p) < 3) eligible = false;
    }
    
    if (unmetAll.length < 3) eligible = false;

    if (eligible) {
      eligibleTheme = theme;
      break;
    }
  }

  if (!eligibleTheme) {
    console.log("No theme meets the strict evidence requirements (>=3 relevant reviews per competitor, no missing severities).");
    return;
  }

  console.log(`\nFOUND ELIGIBLE THEME: ${eligibleTheme.toUpperCase()}`);
  
  console.log(`\n--- 1. FREQUENCY ---`);
  let sumFreq = 0;
  for (const b of brands) {
    const classified = data.filter(r => r.brand === b && r.c);
    const unmet = classified.filter(r => r.c.theme === eligibleTheme && (r.c.type === 'complaint' || r.c.type === 'wish'));
    const freq = classified.length > 0 ? (unmet.length / classified.length) * 100 : 0;
    console.log(`${b}: ${unmet.length}/${classified.length} = ${freq.toFixed(2)}%`);
    sumFreq += freq;
  }
  const avgFreq = sumFreq / 3;
  console.log(`Average Frequency Score: ${avgFreq.toFixed(2)}`);

  console.log(`\n--- 2. FRUSTRATION ---`);
  const unmetAll = data.filter(r => r.c && r.c.theme === eligibleTheme && (r.c.type === 'complaint' || r.c.type === 'wish'));
  let sumSev = 0; let validSev = 0;
  const counts = { mild: 0, moderate: 0, severe: 0, missing: 0 };
  const sevMap = { mild: 33, moderate: 67, severe: 100 };
  for (const r of unmetAll) {
    if (r.c.severity && sevMap[r.c.severity]) {
      sumSev += sevMap[r.c.severity];
      validSev++;
      counts[r.c.severity]++;
    } else counts.missing++;
  }
  console.log(`Severity Counts:`, counts);
  const avgSev = validSev > 0 ? sumSev / validSev : 0;
  console.log(`Frustration Score: ${avgSev.toFixed(2)}`);

  console.log(`\n--- 3. COMPETITOR WEAKNESS ---`);
  const comps = brands.filter(b => b !== target);
  let sumComp = 0;
  for (const c of comps) {
    const compRevs = data.filter(r => r.brand === c && r.c && r.c.theme === eligibleTheme);
    const u = compRevs.filter(r => r.c.type === 'complaint' || r.c.type === 'wish').length;
    const p = compRevs.filter(r => r.c.type === 'praise').length;
    const w = (u + p) > 0 ? (u / (u + p)) * 100 : 0;
    console.log(`${c}: U=${u}, P=${p} -> ${w.toFixed(2)}%`);
    sumComp += w;
  }
  const avgComp = sumComp / comps.length;
  console.log(`Average Competitor Weakness: ${avgComp.toFixed(2)}`);

  console.log(`\n--- 4. BRAND FIT ---`);
  const fitScore = 100;
  console.log(`User Assessment (All Yes): ${fitScore}`);

  console.log(`\n--- 5. FINAL SCORE (Weights 30/25/25/20) ---`);
  const finalScore = (avgFreq * 0.30) + (avgSev * 0.25) + (avgComp * 0.25) + (fitScore * 0.20);
  console.log(`(${avgFreq.toFixed(2)} * 0.30) + (${avgSev.toFixed(2)} * 0.25) + (${avgComp.toFixed(2)} * 0.25) + (${fitScore} * 0.20)`);
  console.log(`Final Score: ${finalScore.toFixed(2)}`);
}
verify();
