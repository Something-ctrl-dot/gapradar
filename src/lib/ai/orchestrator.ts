import { withProviderAttempt } from "./request-lock";
import { Ledger } from "./ledger";
import { AICache } from "./cache";
import { GeminiProvider, GroqProvider } from "./provider";
import { classifyBatchSchema, CLASSIFICATION_SCHEMA, ClassificationResult, ReviewInput } from "./schema";
import { redactPII } from "../redact";
import { persistAnalysisBatch } from "./persistence";

const PROMPT_VERSION = "v1.2";
const SCHEMA_VERSION = "v1.0";
const BATCH_SIZE = 5;

export function validExcerpt(text: string, quote: string) {
  const q = quote.trim();
  if (!q || !text.includes(q)) return false;
  if (q === text.trim()) return true;
  if (q.length < Math.min(15, text.trim().length)) return false;
  let start = text.indexOf(q);
  while (start >= 0) {
    const before = text[start - 1] || " ";
    const after = text[start + q.length] || " ";
    if (!/[\p{L}\p{N}\p{M}]/u.test(before) && !/[\p{L}\p{N}\p{M}]/u.test(after)) return true;
    start = text.indexOf(q, start + 1);
  }
  return false;
}

export function validateCompleteBatch(raw: unknown, reviews: ReviewInput[]) {
  const validated = classifyBatchSchema.parse(raw);
  const expected = new Map(reviews.map(r => [r.review_id, r]));
  if (validated.length !== reviews.length || new Set(validated.map(r => r.review_id)).size !== reviews.length) throw new Error("Incomplete or duplicate AI results");
  for (const r of validated) {
    const source = expected.get(r.review_id);
    if (!source) throw new Error("AI invented review ID");
    if (!validExcerpt(source.text, r.evidence_quote)) throw new Error("Invalid evidence excerpt for " + r.review_id);
  }
  return validated;
}

export class Orchestrator {
  private ledger = new Ledger();
  private cache = new AICache();

  async analyzeBatch(reviews: ReviewInput[], preferredProvider: string): Promise<{ results: ClassificationResult[], cached: number, failed: number, providerUsed: string, modelUsed: string, runId?: string }> {
    if (reviews.length > BATCH_SIZE) throw new Error(`Batch size exceeds ${BATCH_SIZE}`);

    if (!reviews.length || new Set(reviews.map(r => r.review_id)).size !== reviews.length) throw new Error("Empty batch or duplicate review IDs");
    const results: ClassificationResult[] = [];
    const uncachedReviews: (ReviewInput & { cacheKey: string })[] = [];
    let cachedCount = 0;

    for (const r of reviews) {
      const { redactedText } = redactPII(r.text);
      const key = this.cache.getKey(preferredProvider, process.env[`${preferredProvider.toUpperCase()}_MODEL`] || "", PROMPT_VERSION, SCHEMA_VERSION, JSON.stringify([r.review_id, r.language, redactedText]));
      const parsedCache = CLASSIFICATION_SCHEMA.safeParse(await this.cache.get(key));
      const cached = parsedCache.success && Boolean(parsedCache.data.provider?.trim()) && Boolean(parsedCache.data.model?.trim()) && parsedCache.data.review_id === r.review_id && validExcerpt(redactedText, parsedCache.data.evidence_quote) ? parsedCache.data : null;
      
      if (cached) {
        results.push(cached);
        cachedCount++;
      } else {
        uncachedReviews.push({ ...r, text: redactedText, cacheKey: key });
      }
    }


    const finish = async (
      providerUsed: string,
      modelUsed: string
    ) => {
      const safeSources = reviews.map(r => ({
        ...r,
        text: redactPII(r.text).redactedText
      }));

      const checked = validateCompleteBatch(
        results,
        safeSources
      );

      const runId = await persistAnalysisBatch(
        reviews,
        checked
      );

      return {
        results: checked,
        cached: cachedCount,
        failed: 0,
        providerUsed,
        modelUsed,
        runId
      };
    };

    if (uncachedReviews.length === 0) {
      return finish("cache", "cache");
    }

    if (!this.ledger.canRequest()) {
      throw new Error(
        "Rate limit exceeded (local max requests reached). Please wait."
      );
    }

    const providers = preferredProvider === "gemini" ? [new GeminiProvider(), new GroqProvider()] : [new GroqProvider(), new GeminiProvider()];

    let lastError: Error | null = null;

    for (const p of providers) {
      let validated: ClassificationResult[];

      try {
        const rawResults = await withProviderAttempt(
          this.ledger,
          () => p.generate(uncachedReviews)
        );

        validated = validateCompleteBatch(
          rawResults,
          uncachedReviews
        );
      } catch (err: unknown) {
        lastError = err instanceof Error
          ? err
          : new Error(String(err));

        if (lastError.message.includes("invented")) {
          throw lastError;
        }

        continue;
      }

      const enriched = validated.map(r => ({
        ...r,
        provider: p.name,
        model: p.model
      }));

      for (const res of enriched) {
        const source = uncachedReviews.find(
          r => r.review_id === res.review_id
        );

        if (!source) {
          throw new Error("Missing validated source.");
        }

        try {
          await this.cache.set(source.cacheKey, res);
        } catch {
          // Cache availability must not determine run completion.
        }
      }

      results.push(...enriched);

      // Persistence occurs outside the provider retry block.
      return finish(p.name, p.model);
    }

    throw new Error(
      `All providers failed. Last error: ${lastError?.message}`
    );
  }
}
