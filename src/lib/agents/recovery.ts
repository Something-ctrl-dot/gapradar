export const GROQ_COOLDOWN_MS = 62000;

export function providerCooldownMs(
  lastFinishedAt: number | null,
  now = Date.now()
) {
  if (lastFinishedAt === null) return 0;

  return Math.max(
    0,
    GROQ_COOLDOWN_MS - (now - lastFinishedAt)
  );
}


export const RELEASED_LOCK =
  "00000000-0000-0000-0000-000000000000";

export function canReclaimLease(
  token: string,
  updatedAt: string,
  now = Date.now()
) {
  if (token === RELEASED_LOCK) return true;

  const timestamp = Date.parse(updatedAt);

  return Number.isFinite(timestamp) &&
    now - timestamp >= 5 * 60 * 1000;
}

export async function runWithProviderRetry<T>(
  attempt: () => Promise<T>,
  sleep: (ms: number) => Promise<void> =
    ms => new Promise(resolve => setTimeout(resolve, ms))
): Promise<T> {
  for (let i = 0; i < 3; i++) {
    try {
      return await attempt();
    } catch (error) {
      if (i === 2) throw error;

      const message = error instanceof Error
        ? error.message
        : String(error);

      let delay: number;

      if (message.includes("rate_limit_exceeded")) {
        const match = message.match(
          /try again in ([0-9.]+)s/i
        );

        delay = match
          ? Math.ceil(Number(match[1]) * 1000) + 1500
          : 60000;

        if (!Number.isFinite(delay) ||
            delay > 65000) {
          throw error;
        }

        delay = Math.max(
          delay,
          message.includes("tokens per minute")
            ? GROQ_COOLDOWN_MS
            : 2000
        );
      } else if (
        message.includes("json_validate_failed") ||
        message.includes("truncated_output") ||
        error instanceof SyntaxError
      ) {
        delay = 3000;
      } else {
        throw error;
      }

      await sleep(delay);
    }
  }

  throw new Error("Provider retry exhausted");
}


export function compactAgentPrompt(
  prompt: string,
  truncated = false
) {
  return `${prompt}

OUTPUT LENGTH CONTROL:
- Return complete valid JSON with every required field.
- Use short, direct sentences.
- Keep individual explanations concise.
- Avoid repeating the same recommendation across fields.
- Prefer qualitative pilot criteria over invented numbers.
- Preserve all material risks and evidence limitations.
${truncated
  ? "Previous output was truncated. Be substantially more concise while retaining every required field."
  : ""}
`;
}
