import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { z } from "zod";

const reportSchema = z.object({
  run_id: z.string(),
  target_brand: z.string(),
  weights: z.object({ frequency: z.number(), frustration: z.number(), competitor: z.number(), brandFit: z.number() }),
  brand_fit: z.record(z.string(), z.any()),
  results: z.array(z.any()),
});

export async function POST(req: Request) {
  if (!supabase) return NextResponse.json({ error: "DB missing" }, { status: 500 });
  try {
    const body = await req.json();
    const parsed = reportSchema.parse(body);
    const { error } = await supabase.from('gap_reports').insert({
      run_id: parsed.run_id,
      target_brand: parsed.target_brand,
      weights: parsed.weights,
      brand_fit: parsed.brand_fit,
      results: parsed.results
    });
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Error" }, { status: 400 });
  }
}
