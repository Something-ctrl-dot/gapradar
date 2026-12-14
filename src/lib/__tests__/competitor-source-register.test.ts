import { describe, expect, it } from "vitest";
import { canCollectAutomatically, COMPETITOR_SOURCES, type CompetitorSource } from "../competitors/source-register";

const target = "https://example.test/authorized-feed.json";
const today = "2026-12-14";
const approved: CompetitorSource = {
  id: "fixture", brand: "Synthetic fixture", website: "https://example.test/",
  policyUrl: null, reviewedOn: today, decision: "approved",
  rationale: "Test-only hypothetical approval", approval: {
    reference: "TEST-APPROVAL", expiresOn: "2026-12-31", exactUrls: [target],
  },
};

describe("competitor source register", () => {
  it("contains five unique candidate sources", () => {
    expect(COMPETITOR_SOURCES).toHaveLength(5);
    expect(new Set(COMPETITOR_SOURCES.map(s => s.id)).size).toBe(5);
  });
  it("disables automation for every current candidate", () => {
    for (const source of COMPETITOR_SOURCES) expect(canCollectAutomatically(source, source.website, today)).toBe(false);
  });
  it("accepts a hypothetical documented, unexpired, exact HTTPS approval", () => {
    expect(canCollectAutomatically(approved, target, today)).toBe(true);
  });
  it("rejects expired approvals", () => {
    expect(canCollectAutomatically(approved, target, "2027-01-01")).toBe(false);
  });
  it("rejects missing approval and empty permission reference", () => {
    expect(canCollectAutomatically({ ...approved, approval: undefined }, target, today)).toBe(false);
    expect(canCollectAutomatically({ ...approved, approval: { ...approved.approval!, reference: " " } }, target, today)).toBe(false);
  });
  it("rejects other paths, query strings and hosts", () => {
    for (const url of [target + "?x=1", "https://example.test/other", "https://other.test/authorized-feed.json"]) expect(canCollectAutomatically(approved, url, today)).toBe(false);
  });
  it("rejects invalid dates and future-dated reviews", () => {
    expect(canCollectAutomatically(approved, target, "2026-02-30")).toBe(false);
    expect(canCollectAutomatically({ ...approved, reviewedOn: "2026-12-15" }, target, today)).toBe(false);
  });
  it("rejects unsafe URL forms even when included in a hypothetical allowlist", () => {
    for (const url of ["http://example.test/feed", "https://user:pass@example.test/feed", "https://example.test/feed#fragment", "https://example.test:444/feed", "not-a-url"]) {
      expect(canCollectAutomatically({ ...approved, approval: { ...approved.approval!, exactUrls: [url] } }, url, today)).toBe(false);
    }
  });
});
