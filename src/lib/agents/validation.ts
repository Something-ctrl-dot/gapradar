import { supabase } from "../supabase";
import { AnalystSchema, StrategistSchema } from "./types";
import { JoinedReview } from "../dashboard/types";
import { ThemeGap } from "../gaps/types";

export async function buildTrustedAgentInput(gapReportId: string, theme: string) {
  if (!supabase) throw new Error("Database missing");

  const { data: report, error: repErr } = await supabase.from('gap_reports').select('*').eq('id', gapReportId).single();
  if (repErr || !report) throw new Error("Gap report not found");
  if (report.run_id === null) throw new Error("Run ID missing");

  const { data: runData } = await supabase.from('analysis_runs').select('*').eq('id', report.run_id).single();
  if (!runData) throw new Error("Analysis run not found");

  const { data: reviews } = await supabase.from('reviews').select('*').limit(180);
  const { data: classes } = await supabase.from('classifications').select('*').eq('run_id', report.run_id);
  
  if (!reviews || !classes) throw new Error("Failed to fetch data");

  const classMap = new Map(classes.map(c => [c.review_id, c]));
  const joined: JoinedReview[] = reviews.map(r => ({ ...r, classification: classMap.get(r.review_id) || null }));

  // Recalculate score or fetch from stored report results
  const storedResults = report.results as ThemeGap[];
  const gapResult = storedResults.find(g => g.theme === theme);
  if (!gapResult || gapResult.finalScore === null) throw new Error("Gap is unranked or missing");

  const evidence = joined.filter(r => r.classification?.theme === theme);
  const evidenceIds = evidence.map(r => r.review_id);

  return {
    runId: report.run_id,
    gapReportId: report.id,
    theme,
    targetBrand: report.target_brand,
    finalScore: gapResult.finalScore,
    weights: report.weights,
    brandFit: report.brand_fit[theme],
    evidence,
    evidenceIds
  };
}

export function validateAnalystOutput(raw: unknown, allowedEvidenceIds: string[]): import("./types").AnalystOutput {
  const parsed = AnalystSchema.parse(raw);
  for (const id of parsed.evidence_review_ids) {
    if (!allowedEvidenceIds.includes(id)) throw new Error(`Analyst invented evidence ID: ${id}`);
  }
  for (const finding of parsed.evidence_findings) {
    for (const id of finding.supporting_review_ids) {
      if (!allowedEvidenceIds.includes(id)) throw new Error(`Analyst invented supporting ID: ${id}`);
    }
  }
  return parsed;
}

export function validateStrategistOutput(raw: unknown, allowedEvidenceIds: string[]): import("./types").StrategistOutput {
  const parsed = StrategistSchema.parse(raw);
  for (const action of parsed.actions) {
    for (const id of action.evidence_review_ids) {
      if (!allowedEvidenceIds.includes(id)) throw new Error(`Strategist invented evidence ID: ${id}`);
    }
  }
  return parsed;
}
