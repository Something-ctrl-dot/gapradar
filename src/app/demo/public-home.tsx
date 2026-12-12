import Link from "next/link";

import {
  getDemoDashboard,
  demoCoverage
} from "@/lib/demo/dashboard";

import {
  calculateKPIs
} from "@/lib/dashboard/metrics";

import { textQuality } from "@/lib/text-quality";

import {
  navigationGroups,
  moduleHref,
  type Mode
} from "@/lib/demo/navigation";

export default function PublicHome({
  preview = false
}: {
  preview?: boolean
}) {
  const mode: Mode = preview ? "preview" : "public";

  const { data, runs } = getDemoDashboard();
  const quality = demoCoverage(data);
  const metrics = calculateKPIs(data);
  const text = textQuality(data);

  const stats = [
    {
      label: "Synthetic review records",
      value: data.length,
      detail: `${new Set(data.map(r=>r.brand)).size} fictional brands`
    },
    {
      label: "Accepted AI labels",
      value: quality.accepted,
      detail: `${quality.invalidSchema + quality.invalidEvidence} excluded`
    },
    {
      label: "Validation coverage",
      value: `${metrics.coverage?.toFixed(1) ?? "N/A"}%`,
      detail: "Not an accuracy score"
    },
    {
      label: "Unmet-need records",
      value: metrics.unmetSignals,
      detail: "Complaints and wishes"
    }
  ];

  const steps = [
    ["01", "Understand the customer", "/dashboard"],
    ["02", "Prioritise opportunities", "/gaps"],
    ["03", "Inspect AI strategy", "/agents"],
    ["04", "Verify source evidence", "/rag"]
  ];

  return (
    <main className="mx-auto max-w-7xl space-y-8 p-5 text-slate-900 sm:p-8">

      <section className="rounded-2xl bg-slate-900 p-7 text-white sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-widest text-teal-300">
          Marketing intelligence · Portfolio demonstration
        </p>

        <h1 className="mt-5 max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
          Find what customers are missing.
        </h1>

        <p className="mt-5 max-w-2xl leading-relaxed text-slate-300">
          GapRadar connects multilingual customer feedback,
          competitive intelligence and evidence-linked marketing
          strategy for the Indian healthy-snacks category.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={moduleHref("/dashboard", mode)}
            className="rounded-xl bg-teal-600 px-5 py-3 text-sm font-semibold"
          >
            Explore marketing dashboard
          </Link>

          <Link
            href={moduleHref("/gaps", mode)}
            className="rounded-xl border border-slate-500 px-5 py-3 text-sm font-semibold"
          >
            Find market opportunities
          </Link>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(s => (
          <article key={s.label}
            className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">{s.label}</p>
            <p className="mt-2 text-3xl font-bold tabular-nums">
              {s.value}
            </p>
            <p className="mt-1 text-xs text-slate-600">{s.detail}</p>
          </article>
        ))}
      </section>

      <section className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900 space-y-2">
        <h2 className="font-semibold">What this demonstration represents</h2>
        <p>
          Genuine historical AI classifications and retrieval
          outputs from synthetic reviews. Live AI generation,
          database writes and human approvals are restricted
          to the local workspace.
        </p>
        <p>
          {text.uniqueTexts} unique normalised review texts;
          {" "}{text.excessRepeatedTexts} excess repeated texts.
          Translations may also be related. These are not
          independent real customer observations.
        </p>
        <p>
          Schema and evidence validation do not establish
          semantic accuracy. No measured business ROI or
          market-demand claim is made.
        </p>
        <p>
          Historical source run date:{" "}
          {runs[0].created_at.slice(0,10)}.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">
          Explore the workflow
        </h2>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map(([number,label,href]) => (
            <Link
              key={href}
              href={moduleHref(href, mode)}
              className="rounded-xl border bg-white p-5 transition hover:border-teal-500 hover:shadow-sm"
            >
              <p className="text-sm font-bold text-teal-700">
                {number}
              </p>
              <p className="mt-3 font-semibold">{label}</p>
              <p className="mt-2 text-xs text-teal-700">
                Open module
              </p>
            </Link>
          ))}
        </div>
      </section>

      {navigationGroups(mode).map(group => (
        <section key={group.title} className="space-y-3">
          <h2 className="text-xl font-semibold">{group.title}</h2>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {group.modules.map(m => (
              <Link
                key={m.href}
                href={m.href}
                className="rounded-xl border bg-white p-5 transition hover:border-teal-500 hover:shadow-sm"
              >
                <h3 className="font-semibold">{m.label}</h3>
                <p className="mt-2 text-sm text-slate-600">
                  {m.description}
                </p>
              </Link>
            ))}
          </div>
        </section>
      ))}

      <section className="rounded-xl border bg-white p-5 text-sm">
        <h2 className="font-semibold">Try the sample dataset</h2>
        <p className="mt-2 text-slate-600">
          Use synthetic or non-sensitive inputs only.
          Browser-based tools do not submit data for live
          AI classification in the public demo.
        </p>
        <a href="/data/sample-reviews.csv"
          download
          className="mt-3 inline-block font-semibold text-teal-700 underline">
          Download synthetic review CSV
        </a>
      </section>

    </main>
  );
}
