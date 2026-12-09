import { supabase } from "./supabase";
import sample from "@/data/sample-reviews.json";
import { selectManualSample } from "./manual-labels";

export async function loadManualSample() {
  if (!supabase) throw new Error("Database missing");
  const ids = sample.map(r=>r.review_id);
  const rows = [];
  for (let i=0;i<ids.length;i+=50) {
    const {data,error}=await supabase.from("reviews").select("review_id,brand,product,review_text,rating,language").in("review_id",ids.slice(i,i+50));
    if(error || !data) throw new Error("Review retrieval failed");
    rows.push(...data);
  }
  const expected = new Map(sample.map(r=>[r.review_id,r]));
  if(rows.length!==ids.length || rows.some(r=>{const e=expected.get(r.review_id);return !e || e.review_text!==r.review_text || e.brand!==r.brand || e.language!==r.language || e.rating!==r.rating || e.product!==r.product;})) throw new Error("Sample source mismatch");
  const cohort=selectManualSample(rows);
  if(cohort.length!==100) throw new Error("Not enough distinct sample texts for the balanced cohort");
  return cohort;
}
