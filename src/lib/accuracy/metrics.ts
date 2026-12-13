import { CLASSIFICATION_SCHEMA } from "../ai/schema";
import { labelSchema } from "../manual-labels";
import { validExcerpt } from "../ai/evidence";
import type { z } from "zod";

export const fields = ["sentiment", "type", "theme", "severity"] as const;
export type Field = typeof fields[number];
export type HumanLabel = z.infer<typeof labelSchema>;
export type CohortReview = { review_id: string; review_text: string; brand: string; language: string };
export type EvaluationPolicy = "schema" | "evidence";
type PredictionStatus = "valid" | "missing" | "invalid" | "duplicate" | "invalid-evidence";
export type ModelAttribution = { provider: string; model: string } | null;
export type EvaluationRow = CohortReview & { human: HumanLabel; predicted: HumanLabel | null; status: PredictionStatus; attribution: ModelAttribution };

// Only single prediction rows can be attributed unambiguously. Even a
// schema-invalid row may retain its recorded producer for error accounting.
function recordedAttribution(group: unknown[]): ModelAttribution {
  if (group.length !== 1) return null;
  const raw = group[0];
  if (!raw || typeof raw !== "object") return null;
  const p = "provider" in raw && typeof raw.provider === "string" ? raw.provider.trim() : "";
  const m = "model" in raw && typeof raw.model === "string" ? raw.model.trim() : "";
  const unknown = /^(unknown|mixed|cache|n\/a|none|null|undefined)$/i;
  if (!p || !m || unknown.test(p) || unknown.test(m)) return null;
  return {provider:p, model:m};
}

export function getHumanLabels(cohort: CohortReview[], raw: unknown[]) {
  const ids = new Set(cohort.map(r => r.review_id));
  if (ids.size !== cohort.length) throw new Error("Duplicate cohort IDs");
  const labels = new Map<string, HumanLabel>();
  for (const row of raw) {
    const label = labelSchema.parse(row);
    if (!ids.has(label.review_id)) throw new Error("Label outside cohort");
    if (labels.has(label.review_id)) throw new Error("Duplicate human label");
    labels.set(label.review_id, label);
  }
  return labels;
}

function metric(rows: EvaluationRow[], field: Field | "exact") {
  const eligible = rows.filter(r => field !== "severity" || r.human.severity !== null);
  const valid = eligible.filter(r => r.status === "valid");
  const correct = valid.filter(r => r.predicted && (field === "exact" ? fields.every(f => r.human[f] === r.predicted?.[f]) : r.human[field] === r.predicted[field])).length;
  const total = eligible.length;
  return { correct, total, valid: valid.length, accuracy: total ? 100 * correct / total : null, validOnlyAccuracy: valid.length ? 100 * correct / valid.length : null };
}

// Macro F1 across classes present in the human labels (including missing or
// rejected predictions as false negatives). Values are percentages.
export function macroF1(rows: EvaluationRow[], field: Field): number | null {
  const eligible = rows.filter(r => field !== "severity" || r.human.severity !== null);
  const classes = [...new Set(eligible.map(r => r.human[field]))];
  if (!classes.length) return null;
  const scores = classes.map(c => {
    const tp = eligible.filter(r => r.human[field] === c && r.predicted?.[field] === c && r.status === "valid").length;
    const fp = eligible.filter(r => r.human[field] !== c && r.predicted?.[field] === c && r.status === "valid").length;
    const fn = eligible.filter(r => r.human[field] === c).length - tp;
    return 2 * tp / (2 * tp + fp + fn);
  });
  return 100 * scores.reduce((sum, x) => sum + x, 0) / scores.length;
}

function summarize(rows: EvaluationRow[]) {
  return { total: rows.length, valid: rows.filter(r => r.status === "valid").length,
    missing: rows.filter(r => r.status === "missing").length,
    invalid: rows.filter(r => r.status === "invalid").length,
    duplicate: rows.filter(r => r.status === "duplicate").length,
    invalidEvidence: rows.filter(r => r.status === "invalid-evidence").length,
    macroF1: {sentiment:macroF1(rows,"sentiment"),type:macroF1(rows,"type"),theme:macroF1(rows,"theme"),severity:macroF1(rows,"severity")},
    sentiment: metric(rows,"sentiment"), type: metric(rows,"type"), theme: metric(rows,"theme"), severity: metric(rows,"severity"), exact: metric(rows,"exact") };
}

export function evaluate(cohort: CohortReview[], labels: Map<string, HumanLabel>, predictions: unknown[], policy: EvaluationPolicy = "schema") {
  if (!cohort.length || labels.size !== cohort.length || cohort.some(r => !labels.has(r.review_id))) throw new Error("Complete independent labels first");
  const groups = new Map<string, unknown[]>();
  for (const raw of predictions) {
    if (!raw || typeof raw !== "object" || !("review_id" in raw) || typeof raw.review_id !== "string") continue;
    const group = groups.get(raw.review_id) ?? [];
    group.push(raw); groups.set(raw.review_id, group);
  }
  const rows: EvaluationRow[] = cohort.map(r => {
    const group = groups.get(r.review_id) ?? [];
    const parsed = group.length === 1 ? CLASSIFICATION_SCHEMA.safeParse(group[0]) : null;
    const schemaStatus: PredictionStatus = group.length === 0 ? "missing" : group.length > 1 ? "duplicate" : parsed?.success ? "valid" : "invalid";
    const p = parsed?.success ? parsed.data : null;
    const status: PredictionStatus = policy === "evidence" && p && !validExcerpt(r.review_text,p.evidence_quote) ? "invalid-evidence" : schemaStatus;
    return {...r, human: labels.get(r.review_id)!, status, attribution:recordedAttribution(group), predicted: status === "valid" && p ? {review_id:p.review_id, sentiment:p.sentiment,type:p.type,theme:p.theme,severity:p.severity} : null};
  });
  const modelGroups = new Map<string, EvaluationRow[]>();
  for (const row of rows) {
    const key = JSON.stringify(row.attribution);
    const group = modelGroups.get(key) ?? [];
    group.push(row);
    modelGroups.set(key, group);
  }
  const models = [...modelGroups.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([key,group])=>({
    key, attribution:group[0].attribution, ...summarize(group)
  }));
  return { policy, overall: summarize(rows), languages: ["en","hi","hinglish"].map(language => ({language,...summarize(rows.filter(r => r.language === language))})), models, rows };
}

export function confusion(rows: EvaluationRow[], field: Field) {
  const eligible = rows.filter(r => field !== "severity" || r.human.severity !== null);
  const pairs = eligible.map(r => ({ actual: String(r.human[field] ?? "not applicable"), predicted: r.predicted ? String(r.predicted[field] ?? "not applicable") : `[${r.status}]` }));
  const actual = [...new Set(pairs.map(p => p.actual))].sort();
  const predicted = [...new Set([...actual,...pairs.map(p => p.predicted)])].sort();
  return {actual,predicted,counts:actual.map(a => predicted.map(p => pairs.filter(x => x.actual === a && x.predicted === p).length))};
}
