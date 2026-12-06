import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function GET(req: Request) {
  if (process.env.ENABLE_DATABASE !== "true") {
    return NextResponse.json({ error: "Database disabled" }, { status: 403 });
  }
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
    return NextResponse.json({ error: "Execution blocked in production" }, { status: 403 });
  }

  const origin = req.headers.get("origin") || req.headers.get("referer") || "";
  if (!origin.includes("localhost") && !origin.includes("127.0.0.1")) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  if (!supabase) return NextResponse.json({ error: "Supabase missing" }, { status: 500 });

  try {
    const url = new URL(req.url);
    const runId = url.searchParams.get("runId");

    const { data: runs, error: runsError } = await supabase.from('analysis_runs').select('*').order('created_at', { ascending: false });
    if (runsError) throw runsError;

    if (!runs || runs.length === 0) return NextResponse.json({ runs: [], data: [] });
    const activeRunId = runId || runs[0].id;

    const { data: classifications, error: classError } = await supabase.from('classifications').select('*').eq('run_id', activeRunId);
    if (classError) throw classError;

    const { data: reviews, error: revError } = await supabase.from('reviews').select('*').limit(180);
    if (revError) throw revError;

    const classMap = new Map(classifications.map(c => [c.review_id, c]));
    const joinedData = reviews.map(r => ({
      review_id: r.review_id,
      brand: r.brand,
      product: r.product,
      review_text: r.review_text,
      rating: r.rating,
      language: r.language,
      classification: classMap.get(r.review_id) || null
    }));

    return NextResponse.json({ runs, data: joinedData });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Error" }, { status: 500 });
  }
}
