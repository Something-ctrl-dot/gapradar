import { supabase } from "../supabase";
import type {
  ReviewInput,
  ClassificationResult
} from "./schema";

export async function persistAnalysisBatch(
  reviews: ReviewInput[],
  results: ClassificationResult[]
): Promise<string | undefined> {
  if (process.env.ENABLE_DATABASE !== "true") {
    return undefined;
  }

  if (!supabase) {
    throw new Error("Database unavailable.");
  }

  if (
    reviews.length < 1 ||
    reviews.length > 5 ||
    results.length !== reviews.length ||
    new Set(reviews.map(r=>r.review_id)).size !== reviews.length ||
    new Set(results.map(r=>r.review_id)).size !== results.length
  ) {
    throw new Error("Incomplete or duplicate analysis batch.");
  }

  const ids = new Set(reviews.map(r=>r.review_id));

  if (results.some(r =>
    !ids.has(r.review_id) ||
    !r.provider?.trim() ||
    !r.model?.trim()
  )) {
    throw new Error("Invalid classification identity or provenance.");
  }

  const providers = [...new Set(results.map(r=>r.provider!))];
  const models = [...new Set(results.map(r=>r.model!))];

  const { data, error } = await supabase.rpc(
    "save_analysis_batch",
    {
      p_reviews: reviews,
      p_results: results,
      p_provider: providers.length === 1 ? providers[0] : "mixed",
      p_model: models.length === 1 ? models[0] : "mixed"
    }
  );

  if (error || typeof data !== "string" || !data) {
    throw new Error("Analysis persistence failed.");
  }

  return data;
}
