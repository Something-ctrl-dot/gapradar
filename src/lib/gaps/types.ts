export type Weights = { frequency: number; frustration: number; competitor: number; brandFit: number };

export type BrandFit = { 
  needs: boolean | null; 
  positioning: boolean | null; 
  operations: boolean | null; 
  commercial: boolean | null; 
  rationale: string; 
};

export type FrequencyDetail = { brand: string; unmet: number; classified: number; freq: number | null };
export type FrustrationDetail = { counts: { mild: number; moderate: number; severe: number; missing: number }; validCount: number };
export type CompetitorDetail = { brand: string; u: number; p: number; weakness: number | null; reason?: string };

export type ThemeGap = {
  theme: string;
  freq: { score: number | null; details: FrequencyDetail[] };
  frust: { score: number | null; details: FrustrationDetail };
  comp: { score: number | null; details: CompetitorDetail[] };
  fitScore: number | null;
  suff: { valid: boolean; reasons: string[] };
  finalScore: number | null;
  priority: string;
};
