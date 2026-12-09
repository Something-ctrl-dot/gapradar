import { z } from "zod";
import { canonicalReviewText } from "./text-quality";
export const LABELER = "human-v2";
export const labelSchema = z.object({
  review_id: z.string().min(1),
  sentiment: z.enum(["positive","neutral","negative","mixed"]),
  type: z.enum(["complaint","praise","wish","question"]),
  theme: z.enum(["taste","price","quantity","packaging","freshness","nutrition","ingredients","availability","texture","convenience","other"]),
  severity: z.enum(["mild","moderate","severe"]).nullable()
}).strict().refine(v => (v.type === "complaint" || v.type === "wish") ? v.severity !== null : v.severity === null, "Complaints and wishes require severity; praise and questions do not.");

export function selectManualSample<T extends {review_id:string; review_text:string; brand:string; language:string}>(rows:T[]) {
  const seen = new Set<string>();
  const pools = new Map<string,T[]>();
  for (const row of [...rows].sort((a,b)=>a.review_id.localeCompare(b.review_id))) {
    const key = `${row.language}|${row.brand}`;
    const pool = pools.get(key) ?? []; pool.push(row); pools.set(key,pool);
  }
  const result:T[]=[];
  const quotas = {en:34,hi:33,hinglish:33};
  for (const language of ["en","hi","hinglish"] as const) {
    const queues = [...pools.entries()].filter(([k])=>k.startsWith(language+"|")).sort(([a],[b])=>a.localeCompare(b)).map(([,v])=>v);
    let count=0;
    while(count<quotas[language]) {
      let advanced=false;
      for (const q of queues) {
        if(count>=quotas[language]) break;
        while(q.length) {
          const row=q.shift()!; const norm=canonicalReviewText(row.review_text);
          if(seen.has(norm)) continue;
          seen.add(norm); result.push(row); count++; advanced=true; break;
        }
      }
      if(!advanced) break;
    }
  }
  return result;
}
