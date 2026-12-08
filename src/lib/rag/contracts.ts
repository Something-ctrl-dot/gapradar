import { z } from "zod";

export const themes = [
  "taste", "price", "quantity", "packaging",
  "freshness", "nutrition", "ingredients",
  "availability", "texture", "convenience", "other"
] as const;

export const ragRequestSchema = z.object({
  query: z.string().trim().min(3).max(300),
  theme: z.enum(themes).nullable().optional(),
  feedback: z.enum(["all", "unmet", "praise"])
    .default("all"),
  brand: z.enum([
    "Sample Brand A",
    "Sample Brand B",
    "Sample Brand C"
  ]).nullable().optional(),
  language: z.enum(["en", "hi", "hinglish"])
    .nullable().optional(),
  limit: z.number().int().min(1).max(10).default(5)
}).strict();

export const ragResultSchema = z.object({
  results: z.array(z.object({
    review_id: z.string().min(1),
    brand: z.string(),
    language: z.enum(["en", "hi", "hinglish"]),
    review_text: z.string().min(1),
    similarity: z.number().min(-1.001).max(1.001),
    duplicate_review_ids: z.array(z.string())
  })).max(10),
  model: z.string().min(1),
  dataset: z.literal("Synthetic sample reviews")
});

export type RagResponse = z.infer<
  typeof ragResultSchema
>;
