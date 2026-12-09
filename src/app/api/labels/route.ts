import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { isLocalRequest } from "@/lib/local-access";
import { LABELER } from "@/lib/manual-labels";
export async function GET(req:Request) {
  if(!isLocalRequest(req)) return NextResponse.json({error:"Local access only"},{status:403});
  if(!supabase) return NextResponse.json({error:"Database missing"},{status:500});
  const {data,error}=await supabase.from("manual_labels").select("*").eq("labeler_id",LABELER).order("created_at",{ascending:false});
  if(error) return NextResponse.json({error:"Labels unavailable"},{status:500});
  return NextResponse.json(data??[]);
}
