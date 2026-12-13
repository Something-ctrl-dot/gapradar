import { NextResponse } from "next/server";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { isLocalRequest } from "@/lib/local-access";
import { loadManualSample } from "@/lib/manual-source";
import { LABELER } from "@/lib/manual-labels";
import { evaluate, getHumanLabels } from "@/lib/accuracy/metrics";

const BASELINE = "ad944430-722d-48ec-8868-c57e9b4e58ac";
export async function GET(req: Request) {
  if (!isLocalRequest(req)) return NextResponse.json({error:"Local access only"},{status:403});
  if (!supabase) return NextResponse.json({error:"Database unavailable"},{status:503});
  try {
    const cohort = await loadManualSample();
    const {data: raw,error: labelError} = await supabase.from("manual_labels").select("review_id,sentiment,type,theme,severity").eq("labeler_id",LABELER).limit(101);
    if (labelError || !raw) throw new Error("Label retrieval failed");
    const labels = getHumanLabels(cohort,raw);
    const progress = {labelled:labels.size,total:cohort.length};
    if (labels.size !== cohort.length) return NextResponse.json({progress, runs:[], evaluation:null});
    const {data:runs,error:runError} = await supabase.from("analysis_runs").select("id,provider,model,status,total_reviews,completed_reviews,created_at").order("created_at",{ascending:false}).limit(100);
    if (runError || !runs) throw new Error("Run retrieval failed");
    const requested = new URL(req.url).searchParams.get("runId");
    const runId = requested ?? (runs.some(r=>r.id===BASELINE) ? BASELINE : runs[0]?.id);
    if (!runId) return NextResponse.json({progress,runs,evaluation:null});
    if (!z.string().uuid().safeParse(runId).success) return NextResponse.json({error:"Invalid run ID"},{status:400});
    const run = runs.find(r=>r.id===runId);
    if (!run) return NextResponse.json({error:"Selected run unavailable"},{status:404});
    const {data:predictions,error:predictionError} = await supabase.from("classifications").select("review_id,sentiment,type,theme,severity,confidence,evidence_quote,rationale,provider,model").eq("run_id",runId).limit(301);
    if (predictionError || !predictions || predictions.length>300) throw new Error("Classification retrieval failed or exceeds supported limit");
    return NextResponse.json({progress,runs,run,evaluation:evaluate(cohort,labels,predictions),strictEvaluation:evaluate(cohort,labels,predictions,"evidence")});
  } catch {
    return NextResponse.json({error:"Evaluation unavailable. Check cohort integrity, saved labels and database connection."},{status:500});
  }
}
