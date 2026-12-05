import { Ledger } from "./ledger";
import { AICache } from "./cache";
import { GeminiProvider, GroqProvider } from "./provider";
import { classifyBatchSchema, ClassificationResult, ReviewInput } from "./schema";
import { redactPII } from "../redact";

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
      const cached = this.cache.get(key);
      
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

    const providers = preferredProvider === "gemini" ? [new GeminiProvider(), new GroqProvider()] : [new GroqProvider(), new GeminiProvider()];
    let lastError: Error | null = null;

    for (const p of providers) {
      try {
        this.ledger.recordRequest();
        const rawResults = await p.generate(uncachedReviews);
        const validated = classifyBatchSchema.parse(rawResults);
        
        for (const res of validated) {
          const original = uncachedReviews.find(u => u.review_id === res.review_id);
          if (!original) throw new Error(`AI invented review_id: ${res.review_id}`);
          if (!original.text.includes(res.evidence_quote)) throw new Error(`AI invented evidence for ${res.review_id}`);
          
          const enriched = { ...res, provider: p.name, model: p.model };
          this.cache.set(original.cacheKey, enriched);
          results.push(enriched);
        }

        return { results, cached: cachedCount, failed: 0, providerUsed: p.name, modelUsed: p.model };
      } catch (err: unknown) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (lastError.message.includes("invented")) throw lastError; 
      }
    }

    throw new Error(`All providers failed. Last error: ${lastError?.message}`);
  }
}
