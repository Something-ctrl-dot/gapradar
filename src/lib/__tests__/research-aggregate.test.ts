import { describe, expect, it } from "vitest";
import { assertSurveyConsistency, sections, survey } from "../research/aggregate";

describe("Synthetic survey aggregate", () => {
  it("reconciles every distribution and headline metric", () => {
    expect(() => assertSurveyConsistency(survey)).not.toThrow();
    expect(sections.flatMap(s => [...s.keys])).toHaveLength(17);
    expect(survey.quality.usable_after_structured_validation).toBe(53);
  });
  it("rejects a primary research provenance label", () => {
    expect(() => assertSurveyConsistency({...survey, dataset_type: "PRIMARY_RESEARCH"})).toThrow("Only synthetic");
  });
  it("rejects extra top-level fields", () => {
    const data = {...survey, rows: []};
    expect(() => assertSurveyConsistency(data)).toThrow("Unexpected aggregate fields");
  });
  it("rejects an incorrect eligibility total", () => {
    const data = structuredClone(survey);
    data.quality.eligible += 1;
    expect(() => assertSurveyConsistency(data)).toThrow("Quality counts");
  });
  it("uses distinct switching and problem denominators", () => {
    expect(survey.metrics.problem_count).toBe(36);
    expect(survey.metrics.switching_applicable_denominator).toBe(38);
    const data = structuredClone(survey);
    data.metrics.switching_applicable_denominator = 36;
    expect(() => assertSurveyConsistency(data)).toThrow("Switching rate");
  });
  it("rejects a problem severity denominator based on all records", () => {
    const data = structuredClone(survey);
    data.distributions.frustration.denominator = 53;
    expect(() => assertSurveyConsistency(data)).toThrow("Incorrect denominator");
  });
  it("rejects incorrect category percentages", () => {
    const data = structuredClone(survey);
    data.distributions.purchase_driver.categories[0].percent = 99;
    expect(() => assertSurveyConsistency(data)).toThrow("Incorrect category");
  });
  it("retains pending manual labelling counts without inferred labels", () => {
    expect(survey.metrics.experience_texts_pending_manual_labelling).toBe(36);
    expect(survey.metrics.improvement_texts_pending_manual_labelling).toBe(27);
  });
});
