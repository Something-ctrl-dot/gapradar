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
  calculateGapScores
} from "@/lib/gaps/scoring";

const reportSchema = z.object({
  run_id: z.string().min(1),
  target_brand: z.string().min(1),
  weights: weightsSchema,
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
      calculateGapScores(
        theme, joined, parsed.target_brand,
        brands, parsed.weights,
        parsed.brand_fit[theme] || emptyFit
      )
    );

    const { error } = await supabase
      .from("gap_reports").insert({
        run_id: parsed.run_id,
        target_brand: parsed.target_brand,
        weights: parsed.weights,
        brand_fit: parsed.brand_fit,
        results,
      });

    if (error) throw new Error("Gap report save failed");

    return NextResponse.json({
      success: true,
      results,
    });
  } catch (err) {
    return NextResponse.json({
      error: err instanceof Error
        ? err.message : "Request failed",
    }, { status: 400 });
  }
}
