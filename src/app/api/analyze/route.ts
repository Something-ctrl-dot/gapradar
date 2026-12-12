import { NextResponse } from "next/server";
import { Orchestrator } from "@/lib/ai/orchestrator";
import { isLocalRequest } from "@/lib/local-access";
import { supabase } from "@/lib/supabase";
import { redactPII } from "@/lib/redact";

import {
  analysisPayloadSchema,
  readBoundedJSON,
  InputError
} from "@/lib/ai/analyze-input";

export async function POST(req: Request) {
  if (process.env.ENABLE_LIVE_AI !== "true") {
    return NextResponse.json(
      { error: "Live AI is disabled in env." },
      { status: 403 }
    );
  }

  if (!isLocalRequest(req)) {
    return NextResponse.json(
      { error: "Local development requests only." },
      { status: 403 }
    );
  }

  let body: unknown;

  try {
    body = await readBoundedJSON(req);
  } catch (err) {
    if (err instanceof InputError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.status }
      );
    }

    return NextResponse.json(
      { error: "Invalid request." },
      { status: 400 }
    );
  }

  const parsed = analysisPayloadSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({
      error: "Invalid analysis batch. Supply 1–5 unique review IDs, valid review text and a supported language."
    }, { status: 400 });
  }

  const { reviews, preferredProvider } = parsed.data;

  if (process.env.ENABLE_DATABASE === "true") {
    if (!supabase) {
      return NextResponse.json(
        { error: "Database unavailable." },
        { status: 503 }
      );
    }

    try {
      const { data, error } = await supabase
        .from("reviews")
        .select("review_id,review_text,language")
        .in("review_id", reviews.map(r => r.review_id));

      if (error || !data) {
        throw new Error("Source lookup failed");
      }

      const source = new Map(
        data.map(r => [r.review_id, r])
      );

      if (
        data.length !== reviews.length ||
        source.size !== reviews.length ||
        reviews.some(r => {
          const stored = source.get(r.review_id);

          return !stored ||
            stored.review_text !== r.text ||
            stored.language !== r.language ||
            redactPII(r.text).redactedText !== r.text;
        })
      ) {
        return NextResponse.json({
          error: "Source identity mismatch. Database mode requires existing, privacy-screened reviews with exact matching text and language."
        }, { status: 409 });
      }
    } catch {
      return NextResponse.json(
        { error: "Unable to verify review sources." },
        { status: 503 }
      );
    }
  }

  try {
    const orchestrator = new Orchestrator();

    const result = await orchestrator.analyzeBatch(
      reviews, preferredProvider
    );

    return NextResponse.json(result);
  } catch {
    return NextResponse.json({
      error: "Analysis failed. Check local provider availability, request limits and application configuration."
    }, { status: 503 });
  }
}
