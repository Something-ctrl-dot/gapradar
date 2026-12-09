import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { isLocalRequest } from "@/lib/local-access";
import { LABELER, labelSchema } from "@/lib/manual-labels";
import { loadManualSample } from "@/lib/manual-source";

function duplicateResponse() {
  return NextResponse.json(
    { error: "Already labelled; refresh to continue" },
    { status: 409 }
  );
}

export async function POST(req: Request) {
  if (!isLocalRequest(req)) {
    return NextResponse.json(
      { error: "Local access only" },
      { status: 403 }
    );
  }

  if (!supabase) {
    return NextResponse.json(
      { error: "Database missing" },
      { status: 500 }
    );
  }

  let body: unknown;

  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON" },
      { status: 400 }
    );
  }

  const parsed = labelSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid label" },
      { status: 400 }
    );
  }

  try {
    const cohort = await loadManualSample();

    if (!cohort.some(
      r => r.review_id === parsed.data.review_id
    )) {
      return NextResponse.json(
        { error: "Review not in evaluation cohort" },
        { status: 400 }
      );
    }

    const { data: existing, error: readError } =
      await supabase.from("manual_labels")
        .select("id")
        .eq("review_id", parsed.data.review_id)
        .eq("labeler_id", LABELER)
        .limit(1);

    if (readError) {
      throw new Error("Label lookup failed");
    }

    if (existing?.length) {
      return duplicateResponse();
    }

    const { data, error } =
      await supabase.from("manual_labels")
        .insert({
          ...parsed.data,
          labeler_id: LABELER
        })
        .select("*")
        .single();

    if (error?.code === "23505") {
      return duplicateResponse();
    }

    if (error || !data) {
      throw new Error("Label save failed");
    }

    return NextResponse.json({
      success: true,
      label: data
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to save label" },
      { status: 500 }
    );
  }
}
