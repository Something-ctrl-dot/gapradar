import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

import {
  AnalystSchema,
  StrategistSchema,
  CriticSchema
} from "../src/lib/agents/types.ts";

const RUN_ID = "705513b7-9bd6-4691-8268-b6154e8547db";

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

async function main() {
  const snapshot = JSON.parse(
    fs.readFileSync("src/data/demo-snapshot.json", "utf8")
  );

  ensure(
    snapshot.syntheticData === true,
    "Unexpected demonstration dataset"
  );

  const db = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY,
    { auth: { persistSession: false } }
  );

  const query = await db.from("agent_runs")
    .select([
      "id",
      "gap_report_id",
      "theme",
      "status",
      "stage",
      "approval_status",
      "revision_count",
      "analyst_output",
      "original_strategist_output",
      "revised_strategist_output",
      "critic1_output",
      "critic2_output"
    ].join(","))
    .eq("id", RUN_ID)
    .single();

  ensure(
    !query.error && query.data,
    "Historical agent run unavailable"
  );

  const a = query.data;

  const gap = await db.from("gap_reports")
    .select("run_id,target_brand")
    .eq("id", a.gap_report_id)
    .single();

  ensure(
    !gap.error &&
    gap.data?.run_id === snapshot.sourceRun.id &&
    gap.data.target_brand ===
      snapshot.recordedAgent.targetBrand,
    "Source run or target brand mismatch"
  );

  ensure(
    a.theme === "freshness" &&
    a.status === "blocked" &&
    a.stage === "blocked" &&
    a.approval_status === "blocked" &&
    a.revision_count === 1,
    "Unexpected recorded workflow state"
  );

  const analyst = AnalystSchema.parse(a.analyst_output);

  const strategist = StrategistSchema.parse(
    a.original_strategist_output
  );

  const critic1 = CriticSchema.parse(a.critic1_output);

  const revision = StrategistSchema.parse(
    a.revised_strategist_output
  );

  const critic2 = CriticSchema.parse(a.critic2_output);

  ensure(
    critic1.overall_verdict === "revise" &&
    critic2.overall_verdict === "revise",
    "Unexpected critic verdicts"
  );

  const ids = new Set([
    ...analyst.evidence_review_ids,
    ...analyst.evidence_findings.flatMap(
      f => f.supporting_review_ids
    ),
    ...strategist.actions.flatMap(
      a => a.evidence_review_ids
    ),
    ...revision.actions.flatMap(
      a => a.evidence_review_ids
    ),
    ...critic1.issues.flatMap(
      i => i.relevant_evidence_ids
    ),
    ...critic2.issues.flatMap(
      i => i.relevant_evidence_ids
    )
  ]);

  const sourceMap = new Map(
    snapshot.reviews.map(r => [r.review_id, r])
  );

  ensure(
    [...ids].every(id => sourceMap.has(id)),
    "Unknown evidence identifier"
  );

  const evidence = [...ids].sort().map(id => {
    const r = sourceMap.get(id);

    return {
      review_id: id,
      brand: r.brand,
      review_text: r.review_text,
      language: r.language,
      validationStatus: r.validationStatus
    };
  });

  const output = {
    mode: "recorded-agent-demo-candidate",
    syntheticData: true,
    sourceRun: snapshot.sourceRun.id,
    agentRun: RUN_ID,
    theme: a.theme,
    targetBrand: gap.data.target_brand,
    status: a.status,
    stage: a.stage,
    approvalStatus: a.approval_status,
    revisionCount: a.revision_count,
    analyst,
    strategist,
    critic1,
    revision,
    critic2,
    evidence,
    limitations: [
      "Historical AI outputs, not live generation.",
      "Synthetic customer reviews.",
      "Recommendations were not approved.",
      "Original workflow predates stricter public evidence validation.",
      "Numerical proposals are not verified business outcomes."
    ]
  };

  const destination = path.join(
    os.homedir(),
    "Downloads",
    "GapRadar_Agent_Demo_Candidate.json"
  );

  fs.writeFileSync(
    destination,
    JSON.stringify(output, null, 2),
    { mode: 0o600 }
  );

  console.log("PASS: Recorded agent exported");

  console.log(JSON.stringify({
    stages: 5,
    originalActions: strategist.actions.length,
    revisedActions: revision.actions.length,
    firstCritic: critic1.overall_verdict,
    firstCriticIssues: critic1.issues.length,
    finalCritic: critic2.overall_verdict,
    finalCriticIssues: critic2.issues.length,
    approval: a.approval_status,
    evidenceReferences: evidence.length,
    excludedUnderNewValidation: evidence.filter(
      r => r.validationStatus !== "validated"
    ).length
  }, null, 2));

  console.log("File:", destination);
  console.log("Database writes: 0");
  console.log("AI calls: 0");
}

main().catch(e => {
  console.error("STOP:", e.message);
  process.exitCode = 1;
});
