import { createHash } from "node:crypto";
import type { detectCompetitorChanges, CompetitorChange } from "./change-detection";

type History = ReturnType<typeof detectCompetitorChanges>;
type ActionKind = "pricing" | "verify_stock" | "review_document" | "verify_coverage" | "verify_information";
const templates = {
  pricing: { title: "Check price and promotion economics", experiment: "Verify offer duration and comparable pack value. If confirmed with real evidence, test a trial offer against the current offer before changing prices.", kpi: "Contribution margin per order and trial conversion", risk: "A temporary offer or different pack size can make price matching unprofitable." },
  verify_stock: { title: "Verify availability before reacting", experiment: "Obtain an authorised stock observation for the same market and product. Investigate distribution only if a stock issue is confirmed.", kpi: "Share of scheduled observations with confirmed availability", risk: "Unknown availability is not a stockout." },
  review_document: { title: "Review the document change", experiment: "Obtain permitted document versions and compare their content before revising positioning or claims.", kpi: "Share of changed documents reviewed and explained", risk: "A fingerprint change does not establish what changed or why." },
  verify_coverage: { title: "Restore observation coverage", experiment: "Check the source and collection status before interpreting a missing or newly observed item.", kpi: "Comparable observation coverage", risk: "Missing data is not evidence of discontinuation or launch." },
  verify_information: { title: "Confirm missing or newly known information", experiment: "Obtain a comparable authorised observation before making a marketing decision.", kpi: "Share of observations with verified comparable fields", risk: "An information change is not necessarily a market change." },
} as const;
const hash = (text: string) => createHash("sha256").update(text).digest("hex");
function kind(e: CompetitorChange): ActionKind {
  if (e.classification === "coverage_change") return "verify_coverage";
  if (e.field === "availability") return "verify_stock";
  if (e.classification === "knowledge_change") return "verify_information";
  if (e.field === "documentSha256") return "review_document";
  return "pricing";
}
/** Use only the output of the existing validated change detector. No user text or survey inputs. */
export function buildStrategicActions(history: History) {
  if (history.provenance !== "SYNTHETIC_TEST_DATA") throw new Error("Synthetic history required");
  const groups = new Map<string, { kind: ActionKind; entityId: string; events: CompetitorChange[] }>();
  for (const e of history.events) {
    if (e.provenance !== history.provenance) throw new Error("Mixed provenance");
    const k = kind(e), id = hash(JSON.stringify([e.previousRunId, e.currentRunId, e.entityType, e.entityId, k]));
    const group = groups.get(id) ?? { kind: k, entityId: e.entityId, events: [] };
    group.events.push(e);
    groups.set(id, group);
  }
  const rank: ActionKind[] = ["pricing", "verify_stock", "review_document", "verify_coverage", "verify_information"];
  return [...groups.entries()].map(([id, group]) => ({ id, kind: group.kind, entityId: group.entityId, ...templates[group.kind], eventIds: group.events.map(e => e.id), evidence: [...new Set(group.events.flatMap(e => [e.previousEvidence, e.currentEvidence]).filter((x): x is string => x !== null))] })).sort((a,b) => rank.indexOf(a.kind) - rank.indexOf(b.kind) || a.id.localeCompare(b.id));
}
export type StrategicAction = ReturnType<typeof buildStrategicActions>[number];
/** Model may reorder approved candidates only. It cannot supply claims, amounts or arbitrary prose. */
export function validatePriorityOrder(raw: unknown, candidates: readonly StrategicAction[]): string[] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || Object.keys(raw).length !== 1 || !("orderedActionIds" in raw)) throw new Error("Invalid analyst output");
  const ids = raw.orderedActionIds;
  if (!Array.isArray(ids) || ids.length !== candidates.length || ids.some(id => typeof id !== "string") || new Set(ids).size !== ids.length || ids.some(id => !candidates.some(c => c.id === id))) throw new Error("Invalid analyst priority IDs");
  return ids as string[];
}
export type ReportMode = { method: "deterministic_baseline"; provider: null; model: null; aiCalls: 0 } | { method: "ai_prioritised"; provider: "groq"; model: string; aiCalls: 1 };
export function buildStrategicReport(history: History, raw: unknown, mode: ReportMode) {
  const candidates = buildStrategicActions(history);
  const order = validatePriorityOrder(raw, candidates);
  const actions = order.map((id, i) => ({ priority: i + 1, ...candidates.find(c => c.id === id)! }));
  const content = { schemaVersion: 1 as const, provenance: history.provenance, ...mode, runIds: history.runIds, comparisons: history.comparisons, counts: history.counts, facts: history.events, actions, validation: "candidate_ids_and_evidence_only" as const, approvalStatus: "human_review_required" as const, limitations: [...history.limitations, "Actions are conditional hypotheses, not business results or approved recommendations.", "No genuine consumer research, demand estimates, margin data or sales forecasts were supplied.", "AI, when used, prioritises predefined actions only; the deterministic validator is not a second AI critic."] };
  return { reportId: hash(JSON.stringify(content)), ...content };
}
export function baselineStrategicReport(history: History) {
  return buildStrategicReport(history, { orderedActionIds: buildStrategicActions(history).map(a => a.id) }, { method: "deterministic_baseline", provider: null, model: null, aiCalls: 0 });
}
