import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

export async function GET() {
  if (!supabase) return NextResponse.json({ error: "Database not configured" }, { status: 500 });
  
  // Fetch exactly 34 EN, 33 HI, 33 HINGLISH
  const [enRes, hiRes, hiEnRes] = await Promise.all([
    supabase.from('reviews').select('*').eq('language', 'en').limit(34),
    supabase.from('reviews').select('*').eq('language', 'hi').limit(33),
    supabase.from('reviews').select('*').eq('language', 'hinglish').limit(33)
  ]);

  if (enRes.error || hiRes.error || hiEnRes.error) {
    return NextResponse.json({ error: "Failed to fetch reviews" }, { status: 500 });
  }

  const data = [...(enRes.data || []), ...(hiRes.data || []), ...(hiEnRes.data || [])];
  return NextResponse.json(data);
}
