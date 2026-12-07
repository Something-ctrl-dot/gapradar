import { isLocalRequest } from "@/lib/local-access";
import {
  buildTrustedAgentInput,
  getAgentFingerprint,
  validateAnalystOutput,
  validateStrategistOutput,
  validateCriticOutput
} from "@/lib/agents/validation";
import { checkStrategist } from "@/lib/agents/guardrails";
import { NextResponse } from "next/server";
import { z } from "zod";
import { supabase } from "@/lib/supabase";

const schema = z.object({
  runId: z.string().min(1),
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().max(2000).optional(),
});

function fail(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

export async function POST(req: Request) {
  if (!isLocalRequest(req)) {
    return NextResponse.json(
      { error: "Local access only" },
      { status: 403 }
    );
  }

  if (!supabase) return fail("DB missing", 500);
  if (process.env.NODE_ENV === "production") {
    return fail("Blocked in production", 403);
  }

  try {
    const { runId, decision, reason } =
      schema.parse(await req.json());

    const { data: run, error: getErr } =
      await supabase
        .from("agent_runs")
        .select("*")
        .eq("id", runId)
        .single();

    if (getErr || !run) {
      return fail("Run not found", 404);
    }

    if (run.approval_status !== "pending") {
      return fail(
        `Cannot approve: workflow already ${run.approval_status}`
      );
    }

    if (run.status !== "done") {
      return fail(
        `Cannot approve: workflow status is ${run.status}`
      );
    }

    if (run.stage !== "awaiting_approval") {
      return fail(
        `Cannot approve: workflow stage is ${run.stage}`
      );
    }

    if (decision === "approved") {
      if (![0, 1].includes(run.revision_count)) {
        return fail("Invalid revision count");
      }

      const revised = run.revision_count === 1;

      const finalCritic = revised
        ? run.critic2_output
        : run.critic1_output;

      if (finalCritic?.overall_verdict !== "pass") {
        return fail("Final Critic verdict must be pass");
      }

      if (!Array.isArray(finalCritic.issues)) {
        return fail("Incomplete Critic review");
      }

      if (
        finalCritic.issues.some(
          (issue: { severity?: string }) =>
            issue.severity === "critical" ||
            issue.severity === "major"
        )
      ) {
        return fail("Unresolved blocking Critic issues");
      }

      if (
        !run.analyst_output ||
        !run.original_strategist_output ||
        (revised &&
          (!run.revised_strategist_output ||
            run.critic1_output?.overall_verdict !== "revise"))
      ) {
        return fail("Incomplete workflow history");
      }
    }

    if (decision === "approved") {
      try {
        const input = await buildTrustedAgentInput(
          run.gap_report_id,
          run.theme
        );

        if (
          getAgentFingerprint(input) !==
          run.input_fingerprint
        ) {
          return fail(
            "Source evidence changed or workflow is stale",
            409
          );
        }

        validateAnalystOutput(
          run.analyst_output,
          input.evidenceIds
        );

        validateStrategistOutput(
          run.original_strategist_output,
          input.evidenceIds
        );

        const revised = run.revision_count === 1;

        const strategy = validateStrategistOutput(
          revised
            ? run.revised_strategist_output
            : run.original_strategist_output,
          input.evidenceIds
        );

        const critic = validateCriticOutput(
          revised
            ? run.critic2_output
            : run.critic1_output,
          input.evidenceIds
        );

        if (critic.overall_verdict !== "pass") {
          return fail("Final Critic verdict must be pass");
        }

        const issues = checkStrategist(
          strategy,
          input.evidenceIds
        );

        if (issues.some(i =>
          i.severity === "critical" ||
          i.severity === "major"
        )) {
          return fail("Unresolved guardrail violations");
        }
      } catch {
        return fail(
          "Source or workflow validation failed",
          409
        );
      }
    }

    if (!run.updated_at) {
      return fail("Missing workflow version");
    }

    const now = new Date().toISOString();

    const { data: updated, error } =
      await supabase
        .from("agent_runs")
        .update({
          approval_status: decision,
          approval_reason: reason || null,
          approved_at: now,
          updated_at: now,
        })
        .eq("id", runId)
        .eq("approval_status", "pending")
        .eq("status", "done")
        .eq("stage", "awaiting_approval")
        .eq("updated_at", run.updated_at)
        .select("id");

    if (error) {
      return fail("Could not save decision", 500);
    }

    if (!updated || updated.length !== 1) {
      return fail(
        "Workflow changed or decision already recorded",
        409
      );
    }

    return NextResponse.json({
      success: true,
      decision,
    });

  } catch (err) {
    if (err instanceof z.ZodError) {
      return fail("Invalid approval request");
    }

    return fail("Approval request failed");
  }
}
