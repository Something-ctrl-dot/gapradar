export const brands = ["Sample Brand A", "Sample Brand B", "Sample Brand C"] as const;
export type Brand = typeof brands[number];
export type Answer = { id: number; provider: string; prompt: string; text: string };
export type Review = { answerId: number; brand: Brand; decision: "recommended" | "not recommended" | "unclear"; recommendation: string; strength: string; weakness: string };
export function countMentions(text: string, brand: Brand) {
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])${brand.replace(/ /g, "\\s+")}(?![\\p{L}\\p{N}_])`, "giu");
  return Array.from(text.matchAll(pattern)).length;
}

export function belongsToBrand(quote: string, brand: Brand) {
  return countMentions(quote, brand)>0 &&
    brands.every(b=>b===brand || countMentions(quote,b)===0);
}

export function sourceExcerpts(text: string, brand: Brand) {
  const candidates = Array.from(
    text.matchAll(/[^.!?।\r\n]+[.!?।]*/gu),
    m=>m[0].trim()
  );
  return [...new Set(candidates.filter(
    q=>q.length<=1000 && belongsToBrand(q,brand)
  ))];
}

export function syntheticExample(): Answer[] {
  const prompt="Which healthy snack brand should I choose?";
  return [
    {id:1,provider:"Synthetic Test 2",prompt,text:"I recommend Sample Brand C for its freshness. Sample Brand A provides good value for money. I would not recommend Sample Brand B for customers concerned about staleness."},
    {id:2,provider:"Synthetic Test 1",prompt,text:"I recommend Sample Brand A for its affordable pricing. Sample Brand B offers convenient packaging but has freshness concerns. Sample Brand A is my preferred choice."}
  ];
}

export function analyse(answers: Answer[], reviews: Review[]) {
  if (!answers.length || answers.length > 10 || new Set(answers.map(a=>a.id)).size !== answers.length) throw new Error("Use 1–10 distinct answer entries");
  if (answers.some(a=>!a.provider.trim() || !a.prompt.trim() || !a.text.trim() || a.text.length>15000 || a.prompt.length>1000 || a.provider.length>80)) throw new Error("Enter provider, prompt and answer within length limits");
  const rows = answers.flatMap(a=>brands.map(brand=>({answerId:a.id,brand,mentions:countMentions(a.text,brand)})));
  const eligible = rows.filter(r=>r.mentions>0);
  const accepted = new Map<string, Review>();
  for (const r of reviews) {
    const key = `${r.answerId}|${r.brand}`;
    const a = answers.find(a=>a.id===r.answerId);
    if (!a || !eligible.some(x=>x.answerId===r.answerId&&x.brand===r.brand) || accepted.has(key)) throw new Error("Invalid or duplicate review annotation");
    if (!["recommended","not recommended","unclear"].includes(r.decision)) throw new Error("Invalid decision");
    if (r.decision==="recommended" && !r.recommendation.trim()) throw new Error("A recommendation requires a source excerpt");
    for (const quote of [r.recommendation,r.strength,r.weakness]) {
      if (quote && (!quote.trim() || quote.length>1000 || !a.text.includes(quote))) throw new Error("Excerpts must be exact source text (maximum 1,000 characters)");
    }
    for (const quote of [r.recommendation,r.strength,r.weakness]) {
      if (quote && !belongsToBrand(quote,r.brand))
        throw new Error(`Each excerpt must name ${r.brand} and no other tracked brand. Choose a shorter exact excerpt.`);
    }
    accepted.set(key,r);
  }
  const complete = accepted.size===eligible.length;
  const confirmed = [...accepted.values()].filter(r=>r.decision==="recommended");
  const totalMentions = rows.reduce((n,r)=>n+r.mentions,0);
  const stats = brands.map(brand=>{
    const hits = rows.filter(r=>r.brand===brand&&r.mentions>0);
    const mentions = hits.reduce((n,r)=>n+r.mentions,0);
    const annotations=[...accepted.values()].filter(r=>r.brand===brand);
    const recommended = confirmed.filter(r=>r.brand===brand).length;
    return {brand,mentions,answerCount:hits.length,visibility:100*hits.length/answers.length,mentionShare:totalMentions?100*mentions/totalMentions:null,
      reviewed:annotations.length, recommended:complete?recommended:null, recommendationShare:complete&&confirmed.length?100*recommended/confirmed.length:null,
      unclear:annotations.filter(r=>r.decision==="unclear").length,
      strengths:annotations.filter(r=>r.strength).map(r=>({answerId:r.answerId,quote:r.strength})), weaknesses:annotations.filter(r=>r.weakness).map(r=>({answerId:r.answerId,quote:r.weakness}))};
  });
  return {answerCount:answers.length,totalMentions,eligible:eligible.length,reviewed:accepted.size,complete,confirmedRecommendations:complete?confirmed.length:null,stats,rows,annotations:[...accepted.values()]};
}
