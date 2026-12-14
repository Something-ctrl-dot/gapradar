import { describe, it, expect } from "vitest";
import { collectFixture, fixtureBatch } from "../competitors/collection";
import { detectCompetitorChanges } from "../competitors/change-detection";
import { baselineStrategicReport, buildStrategicActions, buildStrategicReport, validatePriorityOrder } from "../competitors/strategic-report";
const history = detectCompetitorChanges([collectFixture(fixtureBatch(1)), collectFixture(fixtureBatch(2))]);
const actions = buildStrategicActions(history);
const ids = actions.map(a => a.id);
describe("Competitor strategic report", () => {
  it("groups related price and promotion movements", () => { expect(actions).toHaveLength(3); expect(actions.find(a => a.kind === "pricing")?.eventIds).toHaveLength(3); });
  it("retains exact facts and source evidence", () => { const r = baselineStrategicReport(history); expect(r.facts).toEqual(history.events); expect(r.actions.flatMap(a => a.eventIds).sort()).toEqual(history.events.map(e => e.id).sort()); });
  it("does not infer stockout or document meaning", () => { expect(actions.find(a => a.kind === "verify_stock")?.risk).toContain("not a stockout"); expect(actions.find(a => a.kind === "review_document")?.risk).toContain("does not establish"); });
  it("accepts a valid alternative priority order", () => { expect(validatePriorityOrder({ orderedActionIds: [...ids].reverse() }, actions)).toEqual([...ids].reverse()); });
  it("rejects unsupported IDs", () => { expect(() => validatePriorityOrder({ orderedActionIds: ["invented", ...ids.slice(1)] }, actions)).toThrow(); });
  it("rejects missing or repeated IDs", () => { expect(() => validatePriorityOrder({ orderedActionIds: ids.slice(1) }, actions)).toThrow(); expect(() => validatePriorityOrder({ orderedActionIds: [ids[0], ids[0], ids[2]] }, actions)).toThrow(); });
  it("rejects injected prose and malformed output", () => { expect(() => validatePriorityOrder({ orderedActionIds: ids, claim: "sales doubled" }, actions)).toThrow(); expect(() => validatePriorityOrder(null, actions)).toThrow(); });
  it("labels offline and AI paths differently and requires review", () => { const a = baselineStrategicReport(history); const b = buildStrategicReport(history, { orderedActionIds: ids }, { method: "ai_prioritised", provider: "groq", model: "openai/gpt-oss-20b", aiCalls: 1 }); expect(a.aiCalls).toBe(0); expect(b.aiCalls).toBe(1); expect(b.approvalStatus).toBe("human_review_required"); expect(a.reportId === b.reportId).toBe(false); });
  it("returns no fabricated actions for empty history", () => { expect(baselineStrategicReport(detectCompetitorChanges([])).actions).toEqual([]); });
  it("produces stable deterministic report IDs", () => { expect(baselineStrategicReport(history)).toEqual(baselineStrategicReport(history)); });
});
