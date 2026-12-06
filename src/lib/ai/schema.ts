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
  theme: z.enum(["taste", "price", "quantity", "packaging", "freshness", "nutrition", "ingredients", "availability", "texture", "convenience", "other"]),
  severity: z.enum(["mild", "moderate", "severe"]).nullable(),
  confidence: z.number().min(0).max(1),
  evidence_quote: z.string(),
  rationale: z.string(),
  provider: z.string().optional(),
  model: z.string().optional(),
}).refine((data) => {
  if ((data.type === "complaint" || data.type === "wish") && !data.severity) return false;
  if ((data.type === "praise" || data.type === "question") && data.severity !== null) return false;
  return true;
}, { message: "Complaints and wishes require severity. Praise and questions must have null severity." });

export type ClassificationResult = z.infer<typeof CLASSIFICATION_SCHEMA>;
export const classifyBatchSchema = z.array(CLASSIFICATION_SCHEMA);
