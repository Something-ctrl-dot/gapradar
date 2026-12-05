import { z } from "zod";

export interface ReviewInput {
  review_id: string;
  text: string;
  language: string;
}

export const CLASSIFICATION_SCHEMA = z.object({
  review_id: z.string(),
  sentiment: z.enum(["positive", "neutral", "negative", "mixed"]),
  type: z.enum(["complaint", "praise", "wish", "question"]),
  theme: z.enum([
    "taste", "price", "quantity", "packaging", "freshness", 
    "nutrition", "ingredients", "availability", "texture", 
    "convenience", "other"
  ]),
  severity: z.enum(["mild", "moderate", "severe"]).nullable(),
  confidence: z.number().min(0).max(1),
  evidence_quote: z.string(),
  rationale: z.string(),
  provider: z.string().optional(),
  model: z.string().optional(),
});

export type ClassificationResult = z.infer<typeof CLASSIFICATION_SCHEMA>;
export const classifyBatchSchema = z.array(CLASSIFICATION_SCHEMA);
