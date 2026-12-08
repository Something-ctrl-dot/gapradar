
import { NextResponse } from "next/server";
import { z } from "zod";
import { isLocalRequest } from "@/lib/local-access";
import {
  buildTrustedAgentInput,
  getAgentFingerprint,
  AGENT_PROMPT_VERSION
} from "@/lib/agents/validation";

const schema = z.object({
  gapReportId: z.string().uuid(),
  theme: z.string().min(1).max(40)
}).strict();

export async function POST(req: Request) {
  if (!isLocalRequest(req)) {
    return NextResponse.json(
      { error: "Local access only" }, { status: 403 }
    );
  }

  let body: unknown;

  try {
    const raw = await req.text();

    if (raw.length > 2048) {
      return NextResponse.json(
        { error: "Request too large" }, { status: 413 }
      );
    }

    body = JSON.parse(raw);
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON" }, { status: 400 }
    );
  }

  const parsed = schema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid context request" }, { status: 400 }
    );
  }

  try {
    const input = await buildTrustedAgentInput(
      parsed.data.gapReportId, parsed.data.theme
    );

    return NextResponse.json({
      promptVersion: AGENT_PROMPT_VERSION,
      fingerprint: getAgentFingerprint(input),
      finalScore: input.finalScore,
      priority: input.priority,
      coverage: input.coverage,
      retrieval: input.retrieval,
      evidence: input.evidence
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to build trusted context" },
      { status: 500 }
    );
  }
}
