import { describe, it, expect } from "vitest";
import { isLocalRequest } from "../local-access";

describe("Local API access", () => {
  it("accepts localhost requests", () => {
    expect(isLocalRequest(
      new Request("http://localhost:3000/api/agents")
    )).toBe(true);
  });

  it("accepts loopback requests", () => {
    expect(isLocalRequest(
      new Request("http://127.0.0.1:3000/api/agents")
    )).toBe(true);
  });

  it("rejects external request URLs", () => {
    expect(isLocalRequest(
      new Request("https://example.com/api/agents")
    )).toBe(false);
  });

  it("rejects deceptive localhost hostnames", () => {
    expect(isLocalRequest(
      new Request("http://localhost.example.com/api/agents")
    )).toBe(false);
  });

  it("rejects foreign origins", () => {
    expect(isLocalRequest(
      new Request("http://localhost:3000/api/agents", {
        headers: { origin: "https://example.com" }
      })
    )).toBe(false);
  });

  it("rejects mismatched host headers", () => {
    expect(isLocalRequest(
      new Request("http://localhost:3000/api/agents", {
        headers: { host: "example.com" }
      })
    )).toBe(false);
  });
});
