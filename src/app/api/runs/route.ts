import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { isLocalRequest } from "@/lib/local-access";

export async function GET(req:Request) {
  if(!isLocalRequest(req)) return NextResponse.json({error:"Local access only"},{status:403});
  if (!supabase) return NextResponse.json({ error: "Database not configured" }, { status: 500 });
  const { data, error } = await supabase.from('analysis_runs').select('*, classifications(*)').order('created_at', { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data || []);
}
