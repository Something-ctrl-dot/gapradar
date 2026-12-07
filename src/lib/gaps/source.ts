import { z } from "zod";
import { supabase } from "../supabase";
import type { JoinedReview } from "../dashboard/types";

export const weightsSchema = z.object({
  frequency: z.number().int().min(0).max(100),
  frustration: z.number().int().min(0).max(100),
  competitor: z.number().int().min(0).max(100),
  brandFit: z.number().int().min(0).max(100),
}).refine(w =>
  w.frequency + w.frustration +
  w.competitor + w.brandFit === 100,
  "Weights must total 100"
);

export const brandFitSchema = z.object({
  needs: z.boolean().nullable(),
  positioning: z.boolean().nullable(),
  operations: z.boolean().nullable(),
  commercial: z.boolean().nullable(),
  rationale: z.string().max(2000).default(""),
});

export async function loadGapSource(runId: string) {
  if (!supabase) throw new Error("Database missing");

  const { data: run, error: runError } = await supabase
    .from("analysis_runs").select("*")
    .eq("id", runId).single();

  if (runError || !run) {
    throw new Error("Analysis run not found");
  }

  const { data: classes, error: classError } =
    await supabase.from("classifications")
      .select("*").eq("run_id", runId);

  if (classError || !classes?.length) {
    throw new Error("Classifications unavailable");
  }

  if (classes.length > 300) {
    throw new Error("Dataset exceeds supported limit");
  }

  const ids = classes.map(c => c.review_id);

  if (ids.some(id => typeof id !== "string")) {
    throw new Error("Invalid review reference");
  }

  if (new Set(ids).size !== ids.length) {
    throw new Error("Duplicate classifications in run");
  }

  const reviews: Omit<JoinedReview, "classification">[] = [];

  for (let i = 0; i < ids.length; i += 50) {
    const { data, error } = await supabase
      .from("reviews")
      .select("review_id,brand,product,review_text,rating,language")
      .in("review_id", ids.slice(i, i + 50));

    if (error || !data) {
      throw new Error("Source review retrieval failed");
    }

    reviews.push(...data);
  }

  if (reviews.length !== ids.length) {
    throw new Error("Source review count mismatch");
  }

  const classMap = new Map(
    classes.map(c => [c.review_id, c])
  );

  const joined: JoinedReview[] = reviews.map(r => ({
    ...r,
    classification: classMap.get(r.review_id) || null,
  }));

  joined.sort((a, b) =>
    a.review_id.localeCompare(b.review_id)
  );

  const brands = [...new Set(
    joined.map(r => r.brand)
  )].sort();

  if (brands.length !== 3) {
    throw new Error("Exactly three brands required");
  }

  return { run, joined, brands };
}
