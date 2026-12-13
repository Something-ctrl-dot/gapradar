import { getRecordedDashboardSummary, getRecordedGapSummary } from "@/lib/demo/summary";

export function RecordedDashboardSummary() {
  const { coverage, kpis, brands, themes } = getRecordedDashboardSummary();
  return (
    <section id="recorded-dashboard-summary" aria-labelledby="recorded-dashboard-heading" className="rounded-xl border bg-white p-5 space-y-4 text-sm">
      <h2 id="recorded-dashboard-heading" className="text-lg font-semibold">Recorded customer feedback summary</h2>
      <p className="text-slate-600">Unfiltered public baseline: three fictional Indian healthy snack brands, all languages. This summary does not change with the interactive filters.</p>
      <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          ["Synthetic review records", coverage.total],
          ["Accepted classifications", coverage.accepted],
          ["Validation coverage", kpis.coverage === null ? "N/A" : `${kpis.coverage.toFixed(1)}%`],
          ["Unmet-need records", kpis.unmetSignals],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg bg-slate-50 p-3 border">
            <dt className="text-slate-600">{label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-amber-800">Validation coverage is not AI accuracy. {coverage.invalidSchema} schema exclusions and {coverage.invalidEvidence} evidence exclusions. The human benchmark is not yet complete.</p>
      <h3 className="font-semibold">Classification coverage by brand</h3>
      <ul className="space-y-1">
        {brands.map(b => <li key={b.brand}>{b.brand}: {b.classified}/{b.total} accepted ({b.coverage?.toFixed(1) ?? "N/A"}%)</li>)}
      </ul>
      <p><strong>Most frequent unmet themes:</strong> {themes.slice(0, 3).map(t => `${t.theme} (${t.count})`).join("; ")}.</p>
      <p className="text-slate-600">Synthetic records and related or repeated texts are not independent customer evidence. No live AI or database calls are made in this public demonstration.</p>
    </section>
  );
}

export function RecordedGapSummary() {
  const { targetBrand, weights, competitorMinimum, coverage, results } = getRecordedGapSummary();
  const eligible = results.filter(g => g.evidenceScore !== null);
  return (
    <section id="recorded-gap-summary" aria-labelledby="recorded-gap-heading" className="rounded-xl border bg-white p-5 space-y-4 text-sm">
      <h2 id="recorded-gap-heading" className="text-lg font-semibold">Recorded opportunity summary</h2>
      <p className="text-slate-600">Unfiltered public baseline for {targetBrand}, all languages: {coverage.accepted} accepted classifications from {coverage.total} synthetic review records. This summary stays fixed when interactive settings change.</p>
      <p>Full score weights: frequency {weights.frequency}%, frustration {weights.frustration}%, competitor weakness {weights.competitor}% and brand fit {weights.brandFit}%. The evidence-only score divides the weighted first three factors by their combined weight. No full score is assigned here because brand fit has not been assessed.</p>
      <p>{eligible.length} of {results.length} unmet themes meet the default evidence requirements, including at least {competitorMinimum} relevant records per competitor.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Baseline evidence-only scores, supporting review counts and evidence confidence</caption>
          <thead className="border-b bg-slate-50"><tr>
            <th scope="col" className="p-2">Theme</th>
            <th scope="col" className="p-2">Evidence-only score / 100</th>
            <th scope="col" className="p-2">Unmet records</th>
            <th scope="col" className="p-2">Relevant competitor records</th>
            <th scope="col" className="p-2">Sample support</th>
          </tr></thead>
          <tbody>{results.map(g => <tr key={g.theme} className="border-b align-top">
            <th scope="row" className="p-2 capitalize font-medium">{g.theme}</th>
            <td className="p-2 tabular-nums">{g.evidenceScore?.toFixed(2) ?? "N/A"}</td>
            <td className="p-2">{g.sampleSizes.frustration}</td>
            <td className="p-2">{g.sampleSizes.competitors.map(c => `${c.brand}: ${c.n}`).join("; ")}</td>
            <td className="p-2">{g.confidence}{!g.suff.valid && <span className="block text-xs text-slate-600">{g.suff.reasons.join("; ")}</span>}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="text-amber-800">Sample support is a descriptive heuristic, not statistical confidence. Synthetic and related reviews do not establish real market demand. Brand fit requires a separate human assessment.</p>
    </section>
  );
}
