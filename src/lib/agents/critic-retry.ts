
import { ZodError } from "zod";

export async function generateValidatedCritic<T>(
  prompt: string,
  generate: (prompt: string) => Promise<unknown>,
  validate: (raw: unknown) => T
): Promise<T> {
  const raw = await generate(prompt);

  try {
    return validate(raw);
  } catch (error) {
    if (!(error instanceof ZodError)) {
      throw error;
    }

    const correction = error.issues.map(issue => ({
      field: issue.path.join("."),
      message: issue.message
    }));

    const retryPrompt = `${prompt}

OUTPUT VALIDATION FAILED:
${JSON.stringify(correction)}

Regenerate the complete required JSON object.
Include EVERY required field.
Do not omit recommended_next_steps.
Return JSON only.`;

    const corrected = await generate(retryPrompt);

    return validate(corrected);
  }
}
