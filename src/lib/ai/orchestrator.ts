import { withProviderAttempt } from "./request-lock";
import { Ledger } from "./ledger";
import { AICache } from "./cache";
import { GeminiProvider, GroqProvider } from "./provider";
import { classifyBatchSchema, ClassificationResult, ReviewInput } from "./schema";
import { redactPII } from "../redact";
import { supabase } from "../supabase";

const PROMPT_VERSION = "v1.0";
const SCHEMA_VERSION = "v1.0";
const BATCH_SIZE = 5;

export class Orchestrator {
  private ledger = new Ledger();
  private cache = new AICache();

  async analyzeBatch(reviews: ReviewInput[], preferredProvider: string): Promise<{ results: ClassificationResult[], cached: number, failed: number, providerUsed: string, modelUsed: string }> {
    if (reviews.length > BATCH_SIZE) throw new Error(`Batch size exceeds ${BATCH_SIZE}`);

    const results: ClassificationResult[] = [];
    const uncachedReviews: (ReviewInput & { cacheKey: string })[] = [];
    let cachedCount = 0;

    for (const r of reviews) {
      const { redactedText } = redactPII(r.text);
      const key = this.cache.getKey(preferredProvider, process.env[`${preferredProvider.toUpperCase()}_MODEL`] || "", PROMPT_VERSION, SCHEMA_VERSION, redactedText);
      const cached = await this.cache.get(key) as ClassificationResult | null;
      
      if (cached) {
        results.push(cached);
        cachedCount++;
      } else {
        uncachedReviews.push({ ...r, text: redactedText, cacheKey: key });
      }
    }

    if (uncachedReviews.length === 0) {
      return { results, cached: cachedCount, failed: 0, providerUsed: "cache", modelUsed: "cache" };
    }

    if (!this.ledger.canRequest()) throw new Error("Rate limit exceeded (local max requests reached). Please wait.");

    let runId: string | undefined;
    if (process.env.ENABLE_DATABASE === "true" && supabase) {
      const { data } = await supabase.from('analysis_runs').insert({
        provider: preferredProvider,
        model: process.env[`${preferredProvider.toUpperCase()}_MODEL`] || '',
        total_reviews: reviews.length,
        status: 'pending'
      }).select('id').single();
      if (data) runId = data.id;
    }

    const providers = preferredProvider === "gemini" ? [new GeminiProvider(), new GroqProvider()] : [new GroqProvider(), new GeminiProvider()];
    let lastError: Error | null = null;

    for (const p of providers) {
      try {
        const rawResults = await withProviderAttempt(
          this.ledger,
          () => p.generate(uncachedReviews)
        );
        const validated = classifyBatchSchema.parse(rawResults);
        
        for (const res of validated) {
          const original = uncachedReviews.find(u => u.review_id === res.review_id);
          if (!original) throw new Error(`AI invented review_id: ${res.review_id}`);
          if (!original.text.includes(res.evidence_quote)) throw new Error(`AI invented evidence for ${res.review_id}`);
          
          const enriched = { ...res, provider: p.name, model: p.model };
          await this.cache.set(original.cacheKey, enriched);
          results.push(enriched);
        }

        if (process.env.ENABLE_DATABASE === "true" && supabase && runId) {
          await supabase.from('analysis_runs').update({ status: 'completed', completed_reviews: reviews.length }).eq('id', runId);
          const inserts = results.map(r => ({ ...r, run_id: runId, review_id: r.review_id }));
          await supabase.from('classifications').insert(inserts);
        }

        return { results, cached: cachedCount, failed: 0, providerUsed: p.name, modelUsed: p.model };
      } catch (err: unknown) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (lastError.message.includes("invented")) throw lastError; 
      }
    }

    if (process.env.ENABLE_DATABASE === "true" && supabase && runId) {
      await supabase.from('analysis_runs').update({ status: 'failed' }).eq('id', runId);
    }

    throw new Error(`All providers failed. Last error: ${lastError?.message}`);
  }
}
