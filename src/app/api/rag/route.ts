
import { NextResponse } from "next/server";
import { isLocalRequest } from "@/lib/local-access";
import { ragRequestSchema } from "@/lib/rag/contracts";
import {
  retrieveReviews, RagBusyError
} from "@/lib/rag/retrieve";

export async function POST(req: Request) {
  if (!isLocalRequest(req)) {
    return NextResponse.json(
      { error: "Local access only" }, { status: 403 }
    );
  }

  let body: unknown;

  try {
    const raw = await req.text();

    if (raw.length > 4096) {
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

  const parsed = ragRequestSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid search or filters" }, { status: 400 }
    );
  }

  try {
    return NextResponse.json(
      await retrieveReviews(parsed.data)
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof RagBusyError
          ? "Another search is running"
          : "Local retrieval failed" },
      { status: error instanceof RagBusyError ? 429 : 500 }
    );
  }
}
