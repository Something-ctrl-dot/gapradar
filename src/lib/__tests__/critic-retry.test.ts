
import { describe, it, expect, vi } from "vitest";
import { z } from "zod";
import {
  generateValidatedCritic
} from "../agents/critic-retry";

const schema = z.object({
  recommended_next_steps: z.array(z.string())
});

const validate = (raw: unknown) => schema.parse(raw);

const valid = {
  recommended_next_steps: ["Review evidence"]
};

describe("Critic validation recovery", () => {
  it("accepts complete output without retry", async () => {
    const generate = vi.fn().mockResolvedValue(valid);

    expect(await generateValidatedCritic(
      "Critic prompt", generate, validate
    )).toEqual(valid);

    expect(generate).toHaveBeenCalledTimes(1);
  });

  it("retries missing required fields once", async () => {
    const generate = vi.fn()
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce(valid);

    expect(await generateValidatedCritic(
      "Critic prompt", generate, validate
    )).toEqual(valid);

    expect(generate).toHaveBeenCalledTimes(2);
    expect(generate.mock.calls[1][0])
      .toContain("recommended_next_steps");
  });

  it("fails safely after a second invalid response", async () => {
    const generate = vi.fn().mockResolvedValue({});

    await expect(generateValidatedCritic(
      "Critic prompt", generate, validate
    )).rejects.toThrow();

    expect(generate).toHaveBeenCalledTimes(2);
  });

  it("does not retry provider or quota errors", async () => {
    const generate = vi.fn().mockRejectedValue(
      new Error("Rate limit exceeded")
    );

    await expect(generateValidatedCritic(
      "Critic prompt", generate, validate
    )).rejects.toThrow("Rate limit exceeded");

    expect(generate).toHaveBeenCalledTimes(1);
  });
});
