import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { z } from "zod";

const LabelSchema = z.object({
  review_id: z.string(),
  sentiment: z.string(),
  type: z.string(),
  theme: z.string(),
  severity: z.string().nullable(),
});

export async function POST(req: Request) {
  if (!supabase) return NextResponse.json({ error: "Database not configured" }, { status: 500 });
  try {
    const body = await req.json();
    const data = LabelSchema.parse(body);
    const { error } = await supabase.from('manual_labels').insert({ ...data, labeler_id: 'anonymous' });
    if (error) throw new Error(error.message);
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
