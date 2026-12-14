import snapshot from "../../../public/research/synthetic-survey.json";

export const survey = snapshot;
export type Survey = typeof survey;
export type Distribution = Survey["distributions"][keyof Survey["distributions"]];

export const sections = [
  { title: "Purchasing behaviour", keys: ["purchase_frequency", "most_recent_brand", "most_recent_product", "usual_product_types", "purchase_driver", "price_band", "purchase_channels"] },
  { title: "Problems and satisfaction", keys: ["all_reported_problems", "most_bothersome_problem", "frustration", "satisfaction", "switching_intention"] },
  { title: "Promotion and discovery", keys: ["promotion", "discovery_channels"] },
  { title: "Survey profile", keys: ["language", "age_band", "city_tier"] },
] as const;

export const labels: Record<keyof Survey["distributions"], string> = {
  purchase_frequency: "Purchase frequency",
  most_recent_brand: "Most recent brand purchased",
  most_recent_product: "Most recent product type",
  usual_product_types: "Usual product types",
  purchase_driver: "Main purchase decision factor",
  price_band: "Typical spend per pack",
  purchase_channels: "Usual purchase channels",
  all_reported_problems: "All reported problems",
  most_bothersome_problem: "Most bothersome problem",
  frustration: "Frustration with most bothersome problem",
  satisfaction: "Overall satisfaction (1–5)",
  switching_intention: "Switching intention (including not applicable)",
  promotion: "Preferred promotional offer",
  discovery_channels: "Brand discovery channels",
  language: "Self-reported feedback language",
  age_band: "Optional age band",
  city_tier: "Optional self-reported city tier",
};

// Validation of the bundled synthetic aggregate, not a primary-research importer.
export function assertSurveyConsistency(data: Survey): void {
  const fail = (message: string): never => { throw new Error(message); };
  const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
  const close = (a: number, b: number) => Math.abs(a - b) <= 0.005001;
  if (data.dataset_type !== "SYNTHETIC_TEST_DATA") fail("Only synthetic survey aggregates are permitted");
  if (Object.keys(data).sort().join(",") !== "dataset_type,distributions,limitations,metrics,quality,question_layout") fail("Unexpected aggregate fields");
  const q = data.quality;
  const m = data.metrics;
  const n = q.usable_after_structured_validation;
  const d = data.distributions;
  if (![q.submissions, q.declined_consent, q.consented_but_ineligible, q.unresolved_consent_or_eligibility, q.eligible, q.held_for_review, q.shared_withdrawal_code_groups, n, m.problem_count, m.no_problem_count, m.switching_applicable_denominator, m.switching_likely_or_very_likely_count, m.experience_texts_pending_manual_labelling, m.improvement_texts_pending_manual_labelling].every(count)) fail("Invalid counts");
  if (q.submissions !== q.declined_consent + q.consented_but_ineligible + q.unresolved_consent_or_eligibility + q.eligible || q.eligible !== n + q.held_for_review || n === 0) fail("Quality counts do not reconcile");
  if (m.problem_count + m.no_problem_count !== n || !close(m.problem_rate_percent, 100 * m.problem_count / n)) fail("Problem rate does not reconcile");
  if (m.switching_applicable_denominator <= 0 || m.switching_applicable_denominator > n || m.switching_likely_or_very_likely_count > m.switching_applicable_denominator || !close(m.switching_likely_or_very_likely_percent, 100 * m.switching_likely_or_very_likely_count / m.switching_applicable_denominator)) fail("Switching rate does not reconcile");
  if (m.experience_texts_pending_manual_labelling > n || m.improvement_texts_pending_manual_labelling > n) fail("Invalid text counts");
  const keys = sections.flatMap(s => [...s.keys]);
  if (Object.keys(d).length !== keys.length || keys.some(key => !d[key])) fail("Unexpected distributions");
  for (const key of keys) {
    const table = d[key];
    const expected = key === "frustration" || key === "most_bothersome_problem" ? m.problem_count : n;
    if (table.denominator !== expected || expected <= 0) fail("Incorrect denominator: " + key);
    if (new Set(table.categories.map(c => c.category)).size !== table.categories.length) fail("Duplicate category: " + key);
    for (const c of table.categories) {
      if (!count(c.count) || c.count > expected || !close(c.percent, 100 * c.count / expected)) fail("Incorrect category count or percentage: " + key);
    }
    if (!table.multiple_responses_allowed && table.categories.reduce((sum, c) => sum + c.count, 0) !== expected) fail("Single-select counts do not reconcile: " + key);
  }
  const satisfaction = d.satisfaction.categories.reduce((sum,c) => sum + Number(c.category)*c.count,0) / n;
  if (!Number.isFinite(satisfaction) || !close(m.mean_satisfaction_1_to_5, satisfaction)) fail("Satisfaction mean does not reconcile");
  const switching = d.switching_intention.categories;
  const na = switching.find(c=>c.category === "Not applicable — no current problem")?.count;
  const likely = switching.filter(c=>c.category.startsWith("4 —") || c.category.startsWith("5 —")).reduce((sum,c)=>sum+c.count,0);
  if (na === undefined || n - na !== m.switching_applicable_denominator || likely !== m.switching_likely_or_very_likely_count) fail("Switching counts do not reconcile");
}
