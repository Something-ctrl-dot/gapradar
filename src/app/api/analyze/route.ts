import { NextResponse } from "next/server";
import { z } from "zod";
import { Orchestrator } from "@/lib/ai/orchestrator";

const payloadSchema = z.object({
  reviews: z.array(z.object({
    review_id: z.string(),
    text: z.string(),
    language: z.string()
  })).max(10),
  preferredProvider: z.enum(["gemini", "groq"])
});

export async function POST(req: Request) {
  if (process.env.ENABLE_LIVE_AI !== "true") {
    return NextResponse.json({ error: "Live AI is disabled in env." }, { status: 403 });
  }
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
    return NextResponse.json({ error: "Execution blocked in production/Vercel." }, { status: 403 });
  }

  const origin = req.headers.get("origin") || req.headers.get("referer") || "";
  if (!origin.includes("localhost") && !origin.includes("127.0.0.1")) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = payloadSchema.parse(body);
    const orchestrator = new Orchestrator();
    const result = await orchestrator.analyzeBatch(parsed.reviews, parsed.preferredProvider);
    return NextResponse.json(result);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
