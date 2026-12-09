
import { describe, it, expect, vi } from "vitest";
import {
  RELEASED_LOCK,
  canReclaimLease,
  providerCooldownMs,
  compactAgentPrompt,
  runWithProviderRetry
} from "../agents/recovery";

describe("Agent workflow recovery", () => {
  it("allows immediate recovery of a released lease", () => {
    expect(canReclaimLease(
      RELEASED_LOCK, new Date().toISOString()
    )).toBe(true);
  });

  it("protects active leases", () => {
    const now = Date.now();

    expect(canReclaimLease(
      "active",
      new Date(now - 1000).toISOString(),
      now
    )).toBe(false);
  });

  it("allows recovery of expired leases", () => {
    const now = Date.now();

    expect(canReclaimLease(
      "old",
      new Date(now - 301000).toISOString(),
      now
    )).toBe(true);
  });

  it("honors provider retry guidance", async () => {
    const attempt = vi.fn()
      .mockRejectedValueOnce(
        new Error(
          "rate_limit_exceeded: try again in 11.6775s"
        )
      )
      .mockResolvedValueOnce("success");

    const sleep = vi.fn().mockResolvedValue(undefined);

    expect(await runWithProviderRetry(
      attempt, sleep
    )).toBe("success");

    expect(attempt).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(13178);
  });

  it("does not retry local quota exhaustion", async () => {
    const attempt = vi.fn().mockRejectedValue(
      new Error("Rate limit exceeded")
    );

    const sleep = vi.fn();

    await expect(runWithProviderRetry(
      attempt, sleep
    )).rejects.toThrow();

    expect(attempt).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("limits provider attempts to three", async () => {
    const attempt = vi.fn().mockRejectedValue(
      new Error("rate_limit_exceeded")
    );

    const sleep = vi.fn().mockResolvedValue(undefined);

    await expect(runWithProviderRetry(
      attempt, sleep
    )).rejects.toThrow();

    expect(attempt).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it("does not sleep through long quota restrictions", async () => {
    const attempt = vi.fn().mockRejectedValue(
      new Error(
        "rate_limit_exceeded: try again in 3600s"
      )
    );

    const sleep = vi.fn();

    await expect(runWithProviderRetry(
      attempt, sleep
    )).rejects.toThrow();

    expect(attempt).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });
});


describe("Preventive Groq cooldown", () => {
  it("spaces consecutive requests", () => {
    expect(
      providerCooldownMs(null, 100000)
    ).toBe(0);

    expect(
      providerCooldownMs(90000, 100000)
    ).toBe(52000);

    expect(
      providerCooldownMs(10000, 100000)
    ).toBe(0);
  });

  it("waits a full window after TPM errors", async () => {
    const attempt = vi.fn()
      .mockRejectedValueOnce(
        new Error(
          "rate_limit_exceeded on tokens per minute: try again in 26.76s"
        )
      )
      .mockResolvedValueOnce("success");

    const sleep = vi.fn()
      .mockResolvedValue(undefined);

    expect(
      await runWithProviderRetry(attempt, sleep)
    ).toBe("success");

    expect(sleep)
      .toHaveBeenCalledWith(62000);

    expect(attempt)
      .toHaveBeenCalledTimes(2);
  });
});


describe("Agent output length control", () => {
  it("preserves the original prompt", () => {
    expect(compactAgentPrompt("Original rules"))
      .toContain("Original rules");
  });

  it("requires complete JSON", () => {
    expect(compactAgentPrompt("Strategy"))
      .toContain("every required field");
  });

  it("changes instructions after truncation", () => {
    expect(compactAgentPrompt("Strategy", true))
      .toContain("Previous output was truncated");
  });
});
