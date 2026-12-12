import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import Papa from "papaparse";
import { createClient } from "@supabase/supabase-js";
import { CLASSIFICATION_SCHEMA } from "../src/lib/ai/schema.ts";

const RUN_ID = "ad944430-722d-48ec-8868-c57e9b4e58ac";
const AGENT_ID = "705513b7-9bd6-4691-8268-b6154e8547db";

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

function excerptValid(text, quote) {
  const q = quote.trim();

  if (!q || !text.includes(q)) return false;
  if (q === text.trim()) return true;
  if (q.length < Math.min(15, text.trim().length)) return false;

  let start = text.indexOf(q);

  while (start >= 0) {
    const before = text[start - 1] || " ";
    const after = text[start + q.length] || " ";

    if (
      !/[\p{L}\p{N}\p{M}]/u.test(before) &&
      !/[\p{L}\p{N}\p{M}]/u.test(after)
    ) return true;

    start = text.indexOf(q, start + 1);
  }

  return false;
}

function safeIdentifier(value) {
  return typeof value === "string" &&
    /^[a-zA-Z0-9._/-]{1,100}$/.test(value)
    ? value : null;
}

function verdict(value) {
  return ["pass", "revise", "reject"].includes(value)
    ? value : null;
}

async function main() {
  ensure(
    process.env.SUPABASE_URL &&
    process.env.SUPABASE_SECRET_KEY,
    "Missing database configuration."
  );

  const db = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY,
    { auth: { persistSession: false } }
  );

  const csv = fs.readFileSync(
    "public/data/sample-reviews.csv", "utf8"
  );

  const parsed = Papa.parse(csv, {
    header: true,
    skipEmptyLines: true
  });

  ensure(
    parsed.errors.length === 0,
    "Invalid bundled CSV."
  );

  const sample = parsed.data;

  ensure(sample.length === 180, "Unexpected sample size.");

  const sampleMap = new Map(
    sample.map(r => [r.review_id, r])
  );

  ensure(sampleMap.size === 180, "Duplicate source IDs.");

  const runQuery = await db.from("analysis_runs")
    .select("id,status,total_reviews,completed_reviews,created_at")
    .eq("id", RUN_ID)
    .single();

  ensure(
    !runQuery.error && runQuery.data,
    "Historical analysis run unavailable."
  );

  const run = runQuery.data;

  ensure(
    run.status === "completed" &&
    run.total_reviews === 180 &&
    run.completed_reviews === 180,
    "Historical run is not complete."
  );

  const classificationQuery = await db
    .from("classifications")
    .select([
      "review_id","sentiment","type","theme",
      "severity","confidence","evidence_quote",
      "rationale","provider","model"
    ].join(","))
    .eq("run_id", RUN_ID)
    .limit(181);

  ensure(
    !classificationQuery.error &&
    classificationQuery.data?.length === 180,
    "Unexpected classification count."
  );

  const classMap = new Map(
    classificationQuery.data.map(
      r => [r.review_id, r]
    )
  );

  ensure(
    classMap.size === 180,
    "Duplicate classification IDs."
  );

  const ids = [...sampleMap.keys()].sort();
  const rows = [];

  let schemaValid = 0;
  let evidenceValid = 0;
  let schemaInvalid = 0;
  let evidenceInvalid = 0;

  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50);

    const query = await db.from("reviews")
      .select("review_id,brand,product,review_text,rating,language")
      .in("review_id", batch);

    ensure(
      !query.error && query.data?.length === batch.length,
      "Source review lookup failed."
    );

    for (const r of query.data) {
      const original = sampleMap.get(r.review_id);

      ensure(original, "Unknown source identifier.");

      ensure(
        r.brand === original.brand &&
        r.product === original.product &&
        r.review_text === original.review_text &&
        r.language === original.language &&
        r.rating === Number(original.rating),
        `Source mismatch: ${r.review_id}`
      );

      ensure(
        classMap.has(r.review_id),
        `Missing classification: ${r.review_id}`
      );

      const validation = CLASSIFICATION_SCHEMA.safeParse(
        classMap.get(r.review_id)
      );

      let classification = null;
      let validationStatus;

      if (!validation.success) {
        schemaInvalid++;
        validationStatus = "invalid-schema";
      } else {
        schemaValid++;

        const c = validation.data;

        if (!excerptValid(r.review_text, c.evidence_quote)) {
          evidenceInvalid++;
          validationStatus = "invalid-evidence";
        } else {
          evidenceValid++;
          validationStatus = "validated";

          classification = {
            review_id: c.review_id,
            sentiment: c.sentiment,
            type: c.type,
            theme: c.theme,
            severity: c.severity,
            confidence: c.confidence,
            evidence_quote: c.evidence_quote,
            provider: safeIdentifier(c.provider),
            model: safeIdentifier(c.model)
          };
        }
      }

      rows.push({
        review_id: r.review_id,
        brand: r.brand,
        product: r.product,
        review_text: r.review_text,
        rating: r.rating,
        language: r.language,
        validationStatus,
        classification
      });
    }
  }

  rows.sort((a,b) =>
    a.review_id.localeCompare(b.review_id)
  );

  ensure(
    rows.length === 180 &&
    new Set(rows.map(r=>r.review_id)).size === 180,
    "Snapshot source reconciliation failed."
  );

  const uniqueTexts = new Set(rows.map(r =>
    r.review_text.normalize("NFKC")
      .trim().toLowerCase().replace(/\s+/g," ")
  )).size;

  const agentQuery = await db.from("agent_runs")
    .select([
      "id","gap_report_id","theme","status","stage",
      "approval_status","revision_count",
      "critic1_output","critic2_output"
    ].join(","))
    .eq("id", AGENT_ID)
    .single();

  ensure(
    !agentQuery.error && agentQuery.data,
    "Recorded agent workflow unavailable."
  );

  const a = agentQuery.data;

  const gapQuery = await db.from("gap_reports")
    .select("run_id,target_brand")
    .eq("id", a.gap_report_id)
    .single();

  ensure(
    !gapQuery.error &&
    gapQuery.data?.run_id === RUN_ID,
    "Agent workflow source run mismatch."
  );

  const agent = {
    theme: safeIdentifier(a.theme),
    targetBrand: gapQuery.data.target_brand,
    status: safeIdentifier(a.status),
    stage: safeIdentifier(a.stage),
    approvalStatus: safeIdentifier(a.approval_status),
    revisionCount: a.revision_count,
    firstCriticVerdict: verdict(
      a.critic1_output?.overall_verdict
    ),
    finalCriticVerdict: verdict(
      a.critic2_output?.overall_verdict
    )
  };

  const snapshot = {
    version: 1,
    mode: "recorded-demonstration-candidate",
    exportedAt: new Date().toISOString(),
    syntheticData: true,
    sourceRun: {
      id: run.id,
      createdAt: run.created_at,
      totalReviews: run.total_reviews
    },
    quality: {
      records: rows.length,
      uniqueTexts,
      excessRepeatedTexts: rows.length - uniqueTexts,
      schemaValid,
      schemaInvalid,
      evidenceValid,
      evidenceInvalid
    },
    reviews: rows,
    recordedAgent: agent,
    limitations: [
      "Historical AI outputs, not live generation.",
      "Synthetic review dataset, not real customer data.",
      "Schema and excerpt validation are not semantic accuracy.",
      "Historical source identity at generation time is not independently established.",
      "Related translations may represent repeated evidence.",
      "Agent status is recorded, not a simulated successful approval."
    ]
  };

  const output = path.join(
    os.homedir(),
    "Downloads",
    "GapRadar_Demo_Candidate.json"
  );

  fs.writeFileSync(
    output,
    JSON.stringify(snapshot, null, 2),
    { mode: 0o600 }
  );

  console.log("PASS: Demonstration candidate exported");
  console.log(JSON.stringify({
    quality: snapshot.quality,
    recordedAgent: agent
  }, null, 2));

  console.log("File:", output);
  console.log("Database writes: 0");
  console.log("AI calls: 0");
}

main().catch(error => {
  console.error("STOP:", error.message);
  process.exitCode = 1;
});
