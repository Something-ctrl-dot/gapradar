import { NextResponse } from "next/server";
import { isLocalRequest } from "@/lib/local-access";
import { loadManualSample } from "@/lib/manual-source";
export async function GET(req:Request) {
  if (!isLocalRequest(req)) return NextResponse.json({error:"Local access only"},{status:403});
  try {return NextResponse.json(await loadManualSample());}
  catch {return NextResponse.json({error:"Unable to load independent sample"},{status:500});}
}
