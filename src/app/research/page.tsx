import DownloadJson from "./download-json";
import type { Metadata } from "next";
import { assertSurveyConsistency, labels, sections, survey, type Distribution } from "@/lib/research/aggregate";

export const metadata: Metadata = {
  title: "Survey Research | GapRadar",
  description: "Explore deterministic marketing survey analytics calculated from explicitly synthetic healthy-snack survey responses. Not real consumer evidence.",
};

function DistributionCard({ title, table }: { title: string; table: Distribution }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h3 className="font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 text-xs text-slate-600">
        Base: {table.denominator} synthetic records · {table.multiple_responses_allowed ? "Multiple selections; total may exceed 100%" : "Single selection"}
      </p>
      <div className="mt-4 space-y-3">
        {table.categories.map(c => (
          <div key={c.category}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
              <span>{c.category}</span>
              <span className="tabular-nums text-slate-600">{c.count} ({c.percent.toFixed(2)}%)</span>
            </div>
            <div aria-hidden="true" className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-teal-600" style={{width: `${c.percent}%`}} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function ResearchPage() {
  assertSurveyConsistency(survey);
  const q = survey.quality;
  const m = survey.metrics;
  const n = q.usable_after_structured_validation;
  const metrics = [
    { label: "Usable synthetic records", value: String(n), note: `${q.submissions} submissions; ${q.held_for_review} held among eligible records` },
    { label: "Reported a problem", value: `${m.problem_rate_percent.toFixed(2)}%`, note: `${m.problem_count} of ${n} usable records` },
    { label: "Mean satisfaction", value: `${m.mean_satisfaction_1_to_5.toFixed(2)}/5`, note: `Base: ${n} usable records` },
    { label: "Likely or very likely to switch", value: `${m.switching_likely_or_very_likely_percent.toFixed(2)}%`, note: `${m.switching_likely_or_very_likely_count} of ${m.switching_applicable_denominator} applicable answers` },
  ];
  return (
    <main className="mx-auto max-w-7xl space-y-8 px-5 py-8 text-slate-900">
      <header className="space-y-3">
        <p className="text-xs font-bold uppercase tracking-widest text-teal-700">Synthetic survey demonstration</p>
        <h1 className="text-3xl font-bold tracking-tight">Survey Research Dashboard</h1>
        <p className="max-w-3xl text-slate-600">Explore healthy-snack purchase behaviour, pain points and promotional preferences using a separate synthetic survey dataset. The figures are calculated offline and displayed from an aggregate snapshot.</p>
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Synthetic test data only. Not genuine primary research, actual market demand, or evidence of observed consumer behaviour. Separate from the 180 synthetic review records.</p>
        <DownloadJson json={JSON.stringify(survey, null, 2)} />
      </header>
      <section aria-label="Survey summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map(metric => <div key={metric.label} className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-600">{metric.label}</p><p className="mt-2 text-2xl font-bold tabular-nums">{metric.value}</p><p className="mt-1 text-xs text-slate-600">{metric.note}</p></div>)}
      </section>
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Data quality and manual review</h2>
        <p className="mt-2 text-sm text-slate-600">{q.submissions} submissions → {q.eligible} eligible → {n} usable. Declined consent: {q.declined_consent}; consented but ineligible: {q.consented_but_ineligible}; unresolved consent or eligibility: {q.unresolved_consent_or_eligibility}.</p>
        <p className="mt-2 text-sm text-slate-600">{q.held_for_review} eligible records held for review. Shared withdrawal codes are not proof of duplicate people.</p>
        <p className="mt-2 text-sm text-slate-600">Pending manual free-text labels: {m.experience_texts_pending_manual_labelling} experience answers and {m.improvement_texts_pending_manual_labelling} improvement answers. No free-text themes have been inferred.</p>
      </section>
      {sections.map(section => <section key={section.title} className="space-y-3"><h2 className="text-xl font-semibold">{section.title}</h2><div className="grid gap-4 lg:grid-cols-2">{section.keys.map(key => <DistributionCard key={key} title={labels[key]} table={survey.distributions[key]} />)}</div></section>)}
      <section className="rounded-xl border border-slate-200 bg-white p-5 text-sm">
        <h2 className="font-semibold">Methodology and limitations</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-600">{survey.limitations.map(note => <li key={note}>{note}</li>)}</ul>
        <p className="mt-3 text-slate-600">The switching question concerns a current problem, whereas the problem gate concerns the most recent purchase. The applicable switching base is derived from its own answer options and is not forced to match the problem gate.</p>
        <p className="mt-3 text-slate-600">No raw survey rows, withdrawal codes, timestamps, or written feedback are included. No upload or AI analysis is available on this page.</p>
      </section>
    </main>
  );
}
