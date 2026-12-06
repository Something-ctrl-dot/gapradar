import { ClassificationResult } from "../ai/schema";

export type JoinedReview = {
  review_id: string;
  brand: string;
  product: string;
  review_text: string;
  rating: number;
  language: string;
  classification: ClassificationResult | null;
};

export type DashboardRun = {
  id: string;
  provider: string;
  model: string;
  status: string;
  total_reviews: number;
  completed_reviews: number;
  created_at: string;
};

export type Filters = {
  brand: string;
  language: string;
  sentiment: string;
  type: string;
  theme: string;
  severity: string;
};
