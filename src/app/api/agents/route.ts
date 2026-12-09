import { isLocalRequest } from "@/lib/local-access";
import { NextResponse } from "next/server";
import { z } from "zod";
import { runAgentWorkflow } from "@/lib/agents/workflow";
import { supabase } from "@/lib/supabase";
import { RELEASED_LOCK } from "@/lib/agents/recovery";

const schema = z.object({ gapReportId: z.string().uuid(), theme: z.string().min(1).max(40) }).strict();

export async function POST(req: Request) {
  if (!isLocalRequest(req)) {
    return NextResponse.json(
      { error: "Local access only" },
      { status: 403 }
    );
  }

  if (process.env.ENABLE_LIVE_AI !== "true") return NextResponse.json({ error: "AI disabled" }, { status: 403 });
  if (process.env.NODE_ENV === "production") return NextResponse.json({ error: "Blocked in production" }, { status: 403 });

  try {
    const body = await req.json();
    const { gapReportId, theme } = schema.parse(body);
    const result = await runAgentWorkflow(gapReportId, theme);
    return NextResponse.json(result);
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Error" }, { status: 400 });
  }
}

export async function GET(req: Request) {
  if (!isLocalRequest(req)) {
    return NextResponse.json(
      { error: "Local access only" },
      { status: 403 }
    );
  }

  if (!supabase) return NextResponse.json({ error: "DB missing" }, { status: 500 });
  const { data, error } = await supabase.from('agent_runs').select('*').order('updated_at', { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json((data || []).map(row => { const safe = {...row}; delete safe.lock_token; delete safe.lock_acquired_at; return {
      ...safe,
      resumable: row.status === "running" &&
        row.lock_token === RELEASED_LOCK
    };
  }));
}
