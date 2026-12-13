import { isLocalRequest } from "@/lib/local-access";
import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { z } from "zod";

import {
  loadGapSource,
  weightsSchema,
  brandFitSchema
} from "@/lib/gaps/source";

import {
  THEMES,
  calculateGapAssessment, LEGACY_COMPETITOR_MINIMUM, MAX_COMPETITOR_MINIMUM
} from "@/lib/gaps/scoring";

const reportSchema = z.object({
  run_id: z.string().uuid(),
  target_brand: z.string().min(1),
  weights: weightsSchema,
  competitor_minimum: z.number().int().min(LEGACY_COMPETITOR_MINIMUM).max(MAX_COMPETITOR_MINIMUM).default(LEGACY_COMPETITOR_MINIMUM),
  brand_fit: z.record(z.string(), brandFitSchema),
});

export async function POST(req: Request) {
  if (!isLocalRequest(req)) {
    return NextResponse.json(
      { error: "Local access only" },
      { status: 403 }
    );
  }

  if (!supabase) {
    return NextResponse.json(
      { error: "DB missing" }, { status: 500 }
    );
  }

  if (
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL
  ) {
    return NextResponse.json(
      { error: "Blocked in production" }, { status: 403 }
    );
  }

  try {
    const parsed = reportSchema.parse(await req.json());
    const { joined, brands } =
      await loadGapSource(parsed.run_id);

    if (!brands.includes(parsed.target_brand)) {
      throw new Error("Unknown target brand");
    }

    const emptyFit = {
      needs: null,
      positioning: null,
      operations: null,
      commercial: null,
      rationale: "",
    };

    const results = THEMES.map(theme =>
      calculateGapAssessment(
        theme, joined, parsed.target_brand,
        brands, parsed.weights,
        parsed.brand_fit[theme] || emptyFit, parsed.competitor_minimum
      )
    );

    if (!results.some(r => r.finalScore !== null)) throw new Error("No eligible completed assessment");
    const { data: saved, error } = await supabase
      .from("gap_reports").insert({
        run_id: parsed.run_id,
        target_brand: parsed.target_brand,
        weights: parsed.weights,
        brand_fit: parsed.brand_fit,
        results,
      }).select("id").single();

    if (error || !saved) throw new Error("Gap report save failed");

    return NextResponse.json({
      success: true,
      reportId: saved.id,
      results,
    });
  } catch (err) {
    return NextResponse.json({
      error: err instanceof Error
        ? err.message : "Request failed",
    }, { status: 400 });
  }
}

export async function GET(req: Request) {
  if (!isLocalRequest(req)) return NextResponse.json({error:"Local access only"},{status:403});
  if (!supabase) return NextResponse.json({error:"Database missing"},{status:500});
  const {data,error}=await supabase.from("gap_reports").select("id,target_brand,created_at,results").order("created_at",{ascending:false}).limit(100);
  if(error) return NextResponse.json({error:"Saved reports unavailable"},{status:500});
  return NextResponse.json((data ?? []).map(r=>({id:r.id,target_brand:r.target_brand,created_at:r.created_at,themes:Array.isArray(r.results)?r.results.filter((g: {theme?:string;finalScore?:number|null})=>typeof g.finalScore==="number" && typeof g.theme==="string" && THEMES.includes(g.theme)).map((g:{theme:string})=>g.theme):[]})));
}
