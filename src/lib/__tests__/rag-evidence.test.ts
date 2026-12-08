
import { describe, it, expect } from "vitest";
import {
  normalizeEvidence, duplicateGroups,
  verifiedRanks, rankEvidence
} from "../rag/evidence";

const source = {
  review_id: "GR-001",
  brand: "Sample Brand A",
  language: "en" as const,
  review_text: "Snack tastes fresh"
};

const hit = {
  ...source,
  similarity: 0.8,
  duplicate_review_ids: []
};

const eligible = new Set(["GR-001"]);

describe("Trusted RAG evidence", () => {
  it("normalizes text", () => {
    expect(normalizeEvidence(" Snack  tastes FRESH "))
      .toBe("snack tastes fresh");
  });

  it("detects cross-brand duplicates", () => {
    expect(duplicateGroups([
      source, {
        ...source,
        review_id: "GR-002",
        brand: "Sample Brand B"
      }
    ]).get("snack tastes fresh"))
      .toEqual(["GR-001", "GR-002"]);
  });

  it("accepts genuine sources", () => {
    expect(verifiedRanks([hit], [source], eligible)
      .get("GR-001")).toBe(0.8);
  });

  it("rejects fabricated IDs", () => {
    expect(() => verifiedRanks(
      [{ ...hit, review_id: "FAKE" }],
      [source], eligible
    )).toThrow();
  });

  it("rejects modified text", () => {
    expect(() => verifiedRanks(
      [{ ...hit, review_text: "Invented guarantee" }],
      [source], eligible
    )).toThrow();
  });

  it("rejects incorrect brands", () => {
    expect(() => verifiedRanks(
      [{ ...hit, brand: "Sample Brand B" }],
      [source], eligible
    )).toThrow();
  });

  it("excludes invalid classifications", () => {
    expect(verifiedRanks([hit], [source], new Set()).size)
      .toBe(0);
  });

  it("ranks without dropping evidence", () => {
    expect(rankEvidence(
      [{ review_id: "A" }, { review_id: "B" }],
      new Map([["B", 0.9]])
    ).map(r => r.review_id)).toEqual(["B", "A"]);
  });

  it("rejects repeated retrieval IDs", () => {
    expect(() => verifiedRanks(
      [hit, hit], [source], eligible
    )).toThrow();
  });
});
