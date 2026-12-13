import { describe, it, expect } from "vitest";
import {
  getRecordedAgent,
  explainAgentLimitations,
  retrospectiveReview
} from "../demo/agent";

const run = getRecordedAgent();

describe("Recorded agent demonstration", () => {
  it("preserves the actual blocked workflow", () => {
    expect(run.status).toBe("blocked");
    expect(run.approvalStatus).toBe("blocked");
    expect(run.revisionCount).toBe(1);
  });

  it("preserves both critic verdicts", () => {
    expect(run.critic1.overall_verdict).toBe("revise");
    expect(run.critic2.overall_verdict).toBe("revise");
  });

  it("preserves the three original and revised actions", () => {
    expect(run.strategist.actions).toHaveLength(3);
    expect(run.revision.actions).toHaveLength(3);
  });

  it("preserves the recorded critic objections", () => {
    expect(run.critic1.issues).toHaveLength(1);
    expect(run.critic2.issues).toHaveLength(2);
  });

  it("reconciles all eleven referenced source records", () => {
    expect(run.evidence).toHaveLength(11);
    expect(run.evidence.every(
      r => r.validationStatus === "validated"
    )).toBe(true);
  });

  it("explains historical evidence-count terminology without changing the count", () => {
    expect(explainAgentLimitations("Data is synthetic; coverage.supplied is 13 records; only 10 were retrieved."))
      .toBe("Data is synthetic; 13 review records were supplied to the AI; only 10 were retrieved.");
  });

  it("explains the field name in other contexts and preserves ordinary text", () => {
    expect(explainAgentLimitations("Check coverage.supplied before ranking."))
      .toBe("Check number of review records supplied to the AI before ranking.");
    expect(explainAgentLimitations("No evidence provided.")).toBe("No evidence provided.");
  });

  it("leaves the recorded Analyst output unchanged", () => {
    const original = run.analyst.data_limitations;
    explainAgentLimitations(original);
    expect(getRecordedAgent().analyst.data_limitations).toBe(original);
  });

  it("keeps retrospective findings separate", () => {
    expect(retrospectiveReview).toHaveLength(5);
    expect(run.revision.actions.some(
      a => a.value_proposition.includes("48 hrs")
    )).toBe(true);
  });
});
