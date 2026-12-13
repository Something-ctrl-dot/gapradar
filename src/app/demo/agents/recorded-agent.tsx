import Link from "next/link";

import {
  getRecordedAgent,
  explainAgentLimitations,
  retrospectiveReview
} from "@/lib/demo/agent";

import type {
  StrategistOutput,
  CriticOutput
} from "@/lib/agents/types";

const panel =
  "rounded-xl border bg-white p-5 shadow-sm space-y-4";

function RawOutput({value}: {value: unknown}) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer font-medium text-teal-700">
        Inspect original structured output
      </summary>
      <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-4 text-xs">
        {JSON.stringify(value, null, 2)}
      </pre>
    </details>
  );
}

function Strategy({
  title,
  output
}: {
  title: string;
  output: StrategistOutput;
}) {
  return (
    <section className={panel}>
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="text-sm text-amber-800">
        Historical unapproved proposals. Numerical targets,
        campaign claims and operating assumptions are not verified.
      </p>

      {output.actions.map(a => (
        <details key={a.action_type}
          className="rounded-lg border p-4">
          <summary className="cursor-pointer font-semibold">
            {a.action_type} — {a.action_title}
          </summary>

          <div className="mt-3 space-y-3 text-sm">
            <p><strong>Objective:</strong> {a.objective}</p>
            <p><strong>Audience hypothesis:</strong> {a.target_audience_hypothesis}</p>
            <p><strong>Customer problem:</strong> {a.customer_problem_addressed}</p>
            <p><strong>Channel:</strong> {a.recommended_channel}</p>
            <p><strong>Proposed message:</strong> {a.campaign_message}</p>
            <p><strong>Value proposition:</strong> {a.value_proposition}</p>

            <div>
              <strong>Proposed execution</strong>
              <ul className="ml-5 list-disc">
                {a.execution_steps.map((s,i) => <li key={i}>{s}</li>)}
              </ul>
            </div>

            <div>
              <strong>Suggested KPIs</strong>
              <ul className="ml-5 list-disc">
                {a.suggested_kpis.map((s,i) => <li key={i}>{s}</li>)}
              </ul>
            </div>

            <p><strong>Experiment hypothesis:</strong> {a.experiment_design.hypothesis}</p>
            <p><strong>Measurement period:</strong> {a.experiment_design.measurement_period}</p>
            <p><strong>Proposed success metric:</strong> {a.experiment_design.primary_success_metric}</p>
            <p><strong>Proposed decision rule:</strong> {a.experiment_design.decision_rule}</p>

            <div>
              <strong>Assumptions</strong>
              <ul className="ml-5 list-disc">
                {a.assumptions.map((s,i) => <li key={i}>{s}</li>)}
              </ul>
            </div>

            <p><strong>Risks:</strong> {a.risks.join("; ")}</p>

            <p><strong>Evidence:</strong>{" "}
              {a.evidence_review_ids.map(id => (
                <a key={id} href={"#evidence-"+id}
                  className="mr-2 text-teal-700 underline">
                  {id}
                </a>
              ))}
            </p>
          </div>
        </details>
      ))}

      <RawOutput value={output}/>
    </section>
  );
}

function Critic({
  title,
  output
}: {
  title: string;
  output: CriticOutput;
}) {
  return (
    <section className={panel}>
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">{title}</h2>
        <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold uppercase text-amber-900">
          {output.overall_verdict}
        </span>
      </div>

      <p className="text-sm">{output.executive_summary}</p>

      {output.issues.map(issue => (
        <article key={issue.issue_id}
          className="rounded-lg border border-amber-200 p-4 text-sm space-y-2">
          <p className="font-semibold uppercase text-amber-800">
            {issue.severity} — {issue.category}
          </p>
          <p><strong>Flagged proposal:</strong> {issue.problematic_claim}</p>
          <p>{issue.explanation}</p>
          <p><strong>Required correction:</strong> {issue.required_correction}</p>
        </article>
      ))}

      <RawOutput value={output}/>
    </section>
  );
}

export default function RecordedAgent() {
  const run = getRecordedAgent();

  const stages = [
    ["Analyst", "Recorded"],
    ["Strategist", "Recorded"],
    ["Critic round 1", run.critic1.overall_verdict],
    ["Strategy revision", "Recorded"],
    ["Critic round 2", run.critic2.overall_verdict],
    ["Human approval", run.approvalStatus]
  ];

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6 text-slate-900">

      <header>
        <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">
          Recorded demonstration
        </p>
        <h1 className="mt-1 text-3xl font-bold">
          AI Strategy Agents
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          {run.targetBrand} · {run.theme} · Historical workflow
        </p>
        <Link href="/demo/gaps" className="text-sm text-teal-700 underline">
          Explore public Gap Finder
        </Link>
      </header>

      <section className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
        This is a genuine previously recorded AI workflow using
        synthetic reviews. It does not run live models, save
        approvals or execute marketing campaigns. Its proposals
        were blocked and must not be treated as approved strategies.
      </section>

      <section className={panel} aria-labelledby="workflow-explanation">
        <h2 id="workflow-explanation" className="text-xl font-semibold">How the AI strategy review works</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
          {[
            ["Analyst", "Summarises the customer problem and supporting review evidence."],
            ["Strategist", "Proposes marketing, sales and promotional actions to test."],
            ["Critic (AI strategy reviewer)", "Flags unsupported claims and requests changes. One revision is allowed."],
            ["Human review", "A person can approve or reject an eligible proposal. Blocked proposals cannot proceed."]
          ].map(([name, description]) => (
            <div key={name} className="rounded-lg border p-3">
              <h3 className="font-semibold">{name}</h3>
              <p className="mt-1 text-slate-600">{description}</p>
            </div>
          ))}
        </div>
        <p className="text-sm text-slate-600">The public page shows a recorded example; it does not execute the workflow.</p>
      </section>

      <section className={panel}>
        <div className="flex flex-wrap justify-between gap-2">
          <h2 className="text-xl font-semibold">Workflow outcome</h2>
          <span className="rounded-full bg-red-100 px-3 py-1 font-semibold text-red-800">
            BLOCKED
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {stages.map(([name,status]) => (
            <div key={name} className="rounded-lg border p-4">
              <p className="font-semibold">{name}</p>
              <p className="mt-1 text-sm capitalize text-slate-600">
                {status}
              </p>
            </div>
          ))}
        </div>

        <p className="text-sm text-slate-600">
          {run.revisionCount} revision attempted ·
          {" "}{run.evidence.length} referenced review records ·
          {" "}No approval granted
        </p>
      </section>

      <section className={panel}>
        <h2 className="text-xl font-semibold">1. Analyst</h2>
        <h3 className="font-semibold">{run.analyst.opportunity_title}</h3>
        <p>{run.analyst.problem_summary}</p>
        <p className="text-sm">
          <strong>Customer need:</strong> {run.analyst.customer_need}
        </p>
        <p className="text-sm">
          <strong>Recorded competitor assessment:</strong>{" "}
          {run.analyst.competitor_comparison}
        </p>
        <div className="rounded-lg border bg-slate-50 p-3 text-sm">
          <p className="font-semibold">Evidence limitations reported by the Analyst</p>
          <p className="mt-1">{explainAgentLimitations(run.analyst.data_limitations)}</p>
          <p className="mt-2 text-xs text-slate-600">Records supplied to the model, records retrieved by search and the {run.evidence.length} referenced source records shown below are different counts. The original AI statement is preserved in the structured output.</p>
        </div>
        <RawOutput value={run.analyst}/>
      </section>

      <Strategy title="2. Original strategy" output={run.strategist}/>
      <Critic title="3. First Critic evaluation" output={run.critic1}/>
      <Strategy title="4. Revised strategy" output={run.revision}/>
      <Critic title="5. Final Critic evaluation" output={run.critic2}/>

      <section className={panel}>
        <h2 className="text-xl font-semibold">
          Independent retrospective review
        </h2>

        <p className="text-sm text-slate-600">
          Additional human-authored or assistant-assisted review findings,
          separate from the historical Critic output.
        </p>

        {retrospectiveReview.map(item => (
          <article key={item.title}
            className="rounded-lg border p-4">
            <h3 className="font-semibold">{item.title}</h3>
            <p className="mt-1 text-sm">{item.detail}</p>
          </article>
        ))}
      </section>

      <section className={panel}>
        <h2 className="text-xl font-semibold">
          Referenced source evidence ({run.evidence.length})
        </h2>

        <p className="text-sm text-slate-600">
          Source identity and excerpt checks are not proof that
          every AI-generated interpretation is correct.
        </p>

        {run.evidence.map(r => (
          <article id={"evidence-"+r.review_id}
            key={r.review_id}
            className="scroll-mt-24 rounded-lg border p-4 text-sm">
            <p className="font-semibold">
              {r.review_id} · {r.brand} · {r.language}
            </p>
            <p className="mt-2">{r.review_text}</p>
          </article>
        ))}
      </section>

      <section className={panel}>
        <h2 className="font-semibold">Limitations</h2>
        <ul className="ml-5 list-disc text-sm text-slate-600">
          {run.limitations.map(s => <li key={s}>{s}</li>)}
          <li>Recorded workflow scores and evidence coverage may differ from the stricter public Gap Finder.</li>
          <li>Historical outputs are not a demonstration of the latest security prompt version.</li>
        </ul>
      </section>
    </main>
  );
}
