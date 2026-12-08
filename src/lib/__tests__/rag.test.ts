import { describe, it, expect } from "vitest";
import {
  ragRequestSchema,
  ragResultSchema
} from "../rag/contracts";

describe("RAG retrieval contracts", () => {
  it("accepts English queries", () => {
    expect(ragRequestSchema.safeParse({
      query: "Snacks become stale",
      theme: "freshness",
      feedback: "unmet"
    }).success).toBe(true);
  });

  it("accepts Hindi and Hinglish queries", () => {
    for (const query of [
      "नमकीन बासी हो जाता है",
      "Packet ka crunch nahi rehta"
    ]) {
      expect(ragRequestSchema.safeParse({
        query
      }).success).toBe(true);
    }
  });

  it("rejects invalid filters", () => {
    expect(ragRequestSchema.safeParse({
      query: "Snack reviews",
      theme: "unknown"
    }).success).toBe(false);
  });

  it("rejects excessive result limits", () => {
    expect(ragRequestSchema.safeParse({
      query: "Snack reviews",
      limit: 1000
    }).success).toBe(false);
  });

  it("rejects empty queries", () => {
    expect(ragRequestSchema.safeParse({
      query: " "
    }).success).toBe(false);
  });

  it("accepts genuine empty-result responses", () => {
    expect(ragResultSchema.safeParse({
      results: [],
      model: "test-model",
      dataset: "Synthetic sample reviews"
    }).success).toBe(true);
  });

  it("rejects impossible similarity values", () => {
    expect(ragResultSchema.safeParse({
      results: [{
        review_id: "GR-001",
        brand: "Sample Brand A",
        language: "en",
        review_text: "Test fixture",
        similarity: 2,
        duplicate_review_ids: []
      }],
      model: "test-model",
      dataset: "Synthetic sample reviews"
    }).success).toBe(false);
  });
});
