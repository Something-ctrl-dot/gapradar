import { z } from "zod";

export const MAX_BODY_BYTES = 64 * 1024;

export const analysisPayloadSchema = z.object({
  reviews: z.array(z.object({
    review_id: z.string().min(1).max(100)
      .refine(s => s === s.trim()),
    text: z.string().min(1).max(2000)
      .refine(s => Boolean(s.trim())),
    language: z.enum(["en", "hi", "hinglish"])
  }).strict()).min(1).max(5),
  preferredProvider: z.enum(["gemini", "groq"])
}).strict().refine(
  data => new Set(
    data.reviews.map(r => r.review_id)
  ).size === data.reviews.length,
  { message: "Duplicate review IDs" }
);

export class InputError extends Error {
  constructor(
    message: string,
    public status: number
  ) {
    super(message);
  }
}

export async function readBoundedJSON(
  req: Request
): Promise<unknown> {
  const media = req.headers.get("content-type")
    ?.split(";")[0].trim().toLowerCase();

  if (media !== "application/json") {
    throw new InputError(
      "Content-Type must be application/json.", 415
    );
  }

  const length = req.headers.get("content-length");

  if (length !== null) {
    if (!/^\d+$/.test(length)) {
      throw new InputError("Invalid content length.", 400);
    }

    if (Number(length) > MAX_BODY_BYTES) {
      throw new InputError("Request body exceeds 64 KB.", 413);
    }
  }

  if (!req.body) {
    throw new InputError("Missing request body.", 400);
  }

  const reader = req.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      bytes += value.byteLength;

      if (bytes > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => undefined);

        throw new InputError(
          "Request body exceeds 64 KB.", 413
        );
      }

      text += decoder.decode(value, { stream: true });
    }

    text += decoder.decode();

    return JSON.parse(text);
  } catch (err) {
    if (err instanceof InputError) throw err;

    throw new InputError(
      "Malformed JSON request.", 400
    );
  } finally {
    reader.releaseLock();
  }
}
