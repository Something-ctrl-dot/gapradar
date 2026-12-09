import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { isLocalRequest } from "@/lib/local-access";

export async function GET(req: Request) {
  if (!isLocalRequest(req) || process.env.ENABLE_DATABASE !== "true") {
    return NextResponse.json({ error: "Local database access only" }, { status: 403 });
  }
  if (!supabase) return NextResponse.json({ error: "Database missing" }, { status: 500 });
  try {
    const runId = new URL(req.url).searchParams.get("runId");
    const { data: runs, error: runsError } = await supabase.from("analysis_runs")
      .select("id,provider,model,status,total_reviews,completed_reviews,created_at").order("created_at", { ascending: false });
    if (runsError) throw runsError;
    if (!runs?.length) return NextResponse.json({ runs: [], data: [] });
    const run = runs.find(r => r.id === (runId ?? runs[0].id));
    if (!run) return NextResponse.json({ error: "Analysis run not found" }, { status: 404 });
    const { data: classes, error: classError } = await supabase.from("classifications")
      .select("*").eq("run_id", run.id).limit(301);
    if (classError || !classes) throw new Error("Classification retrieval failed");
    const ids = classes.map(c => c.review_id);
    if (ids.length > 300 || new Set(ids).size !== ids.length) throw new Error("Unsupported or duplicate run records");
    const classMap = new Map(classes.map(c => [c.review_id, c]));
    const joined = [];
    for (let i = 0; i < ids.length; i += 50) {
      const { data: reviews, error } = await supabase.from("reviews")
        .select("review_id,brand,product,review_text,rating,language").in("review_id", ids.slice(i,i+50));
      if (error || !reviews) throw new Error("Review retrieval failed");
      joined.push(...reviews.map(r => ({ ...r, classification: classMap.get(r.review_id) ?? null })));
    }
    if (joined.length !== ids.length) throw new Error("Run has missing linked reviews");
    joined.sort((a,b) => a.review_id.localeCompare(b.review_id));
    return NextResponse.json({ runs, data: joined });
  } catch {
    return NextResponse.json({ error: "Unable to load linked analysis records" }, { status: 500 });
  }
}
