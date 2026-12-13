"use client";
import { useState, useEffect, useMemo, type ReactNode } from "react";
import Link from "next/link";

import { getDemoDashboard, demoCoverage } from "@/lib/demo/dashboard";
import { calculateDemoGap, demoEvidence } from "@/lib/demo/gaps";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { JoinedReview } from "@/lib/dashboard/types";
import { textQuality } from "@/lib/text-quality";
import { THEMES, calculateGapAssessment, getValidData, DEFAULT_COMPETITOR_MINIMUM, MAX_COMPETITOR_MINIMUM } from "@/lib/gaps/scoring";
import { Weights, BrandFit, FrequencyDetail, CompetitorDetail } from "@/lib/gaps/types";

export default function GapsClient({
  recorded = false,
  recordedSummary
}: {
  recorded?: boolean;
  recordedSummary?: ReactNode;
}) {
  const [data, setData] = useState<JoinedReview[]>([]);
  const [activeRunId, setActiveRunId] = useState<string>("");
  const [targetBrand, setTargetBrand] = useState("Sample Brand A");
  const [language, setLanguage] = useState("All");
  const [weights, setWeights] = useState<Weights>({ frequency: 30, frustration: 25, competitor: 25, brandFit: 20 });
  const [competitorMinimum, setCompetitorMinimum] = useState(DEFAULT_COMPETITOR_MINIMUM);
  const [brandFitMap, setBrandFitMap] = useState<Record<string, BrandFit>>({});
  const [exporting, setExporting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savedId, setSavedId] = useState("");

  useEffect(() => {
    Promise.resolve().then(async () =>
      recorded
        ? getDemoDashboard()
        : await (await fetch("/api/dashboard")).json()
    )
      .then(json => {
        if (json.error) throw new Error(json.error);
        setData(json.data || []);
        if (json.runs?.length > 0) setActiveRunId(json.runs[0].id);
      }).catch(e => setError(e instanceof Error ? e.message : "Failed to load gaps")).finally(() => setLoading(false));
  }, [recorded]);

  const activeData = useMemo(() => data.filter(r => language === "All" || r.language === language), [data, language]);
  const brands = Array.from(new Set(data.map(d => d.brand))).sort();

  const themesWithUnmet = useMemo(() => {
    const set = new Set<string>();
    getValidData(activeData).forEach(r => {
      if (r.classification && (r.classification.type === "complaint" || r.classification.type === "wish")) {
        set.add(r.classification.theme);
      }
    });
    return THEMES.filter(t => set.has(t));
  }, [activeData]);

  const weightSum = weights.frequency + weights.frustration + weights.competitor + weights.brandFit;

  const weightsValid = weightSum === 100 && Object.values(weights).every(w => Number.isInteger(w) && w >= 0 && w <= 100);
  const quality = textQuality(activeData);
  const gaps = useMemo(() => {
    if (!weightsValid || brands.length !== 3) return [];
    return themesWithUnmet.map(theme => {
      const fit = brandFitMap[theme] || { needs: null, positioning: null, operations: null, commercial: null, rationale: "" };
      return (recorded ? calculateDemoGap : calculateGapAssessment)(
        theme, activeData, targetBrand, brands, weights, fit, competitorMinimum
      );
    }).sort((a, b) => {
      if (a.finalScore === null && b.finalScore === null) return 0;
      if (a.finalScore === null) return 1;
      if (b.finalScore === null) return -1;
      return b.finalScore - a.finalScore;
    });
  }, [themesWithUnmet, activeData, targetBrand, brands, weights, brandFitMap, weightsValid, recorded, competitorMinimum]);

  const ranked = gaps.filter(g => g.finalScore !== null);
  const canSave = weightsValid && (recorded || language === "All") && ranked.length > 0 && Boolean(activeRunId) && brands.length === 3 && brands.includes(targetBrand);
  const handleExport = async () => {
    if (!canSave) return;
    setSavedId("");
    setExporting(true);
    try {
      if (recorded) {
        const report = {
          mode: "recorded-demo",
          syntheticData: true,
          run_id: activeRunId,
          target_brand: targetBrand,
          language,
          weights,
          competitor_minimum: competitorMinimum,
          brand_fit: brandFitMap,
          quality: demoCoverage(activeData),
          results: gaps,
          evidence: ranked.map(g => ({
            theme: g.theme,
            records: demoEvidence(activeData, g.theme)
          })),
          limitations: [
            "Calculated from historical validated AI labels.",
            "Not a live AI generation or a database-saved report.",
            "Brand fit is a user-entered assumption.",
            "Repeated and translated reviews may be related.",
            "Scores are not estimates of market demand or ROI.",
            "Evidence confidence is a heuristic, not statistical confidence."
          ]
        };

        const url = URL.createObjectURL(
          new Blob(
            [JSON.stringify(report, null, 2)],
            { type: "application/json" }
          )
        );

        const a = document.createElement("a");
        a.href = url;
        a.download = "gapradar-demo-gap-report.json";
        a.click();
        URL.revokeObjectURL(url);
        return;
      }

      const res = await fetch("/api/gaps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ run_id: activeRunId, target_brand: targetBrand, weights, competitor_minimum: competitorMinimum, brand_fit: brandFitMap })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Export failed");
      setSavedId(json.reportId);
      const blob = new Blob([JSON.stringify({ report_id: json.reportId, run_id: activeRunId, target_brand: targetBrand, weights, competitor_minimum: competitorMinimum, brand_fit: brandFitMap, results: json.results }, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "gap-report.json"; a.click();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to save/export report.");
    } finally {
      setExporting(false);
    }
  };

  if (error && !data.length) return <div role="alert" className="p-8 text-red-700">{error}</div>;
  if (recorded && loading && recordedSummary) return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-8 text-slate-950">
      <div className="mx-auto max-w-7xl space-y-6">
        <header><Link href="/" className="text-sm text-teal-700 underline">&larr; Back to Home</Link><h1 className="mt-2 text-3xl font-bold">Gap Finder</h1></header>
        {recordedSummary}
        <p className="text-sm text-slate-600">Interactive scoring controls and exports require JavaScript.</p>
      </div>
    </main>
  );
  if (loading) return <div className="p-12 text-center text-slate-500">Loading...</div>;

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-8 text-slate-950">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 border-b pb-4">
          <div>
            <Link href="/" className="text-sm font-medium text-teal-600 hover:underline">&larr; Back to Home</Link>
            <h1 className="text-3xl font-bold mt-2">Gap Finder</h1>
            <p className="text-sm text-slate-500">Identify high-priority marketing opportunities based on genuine AI classifications.</p>
          </div>
          <button onClick={handleExport} disabled={exporting || !canSave} className="px-4 py-2 bg-slate-900 text-white rounded-lg text-sm disabled:opacity-50">{recorded ? "Export Demo Report" : "Save & Export Report"}</button>
        </header>

        {recorded && recordedSummary}

        {recorded ? (
          <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <strong>Recorded public demonstration</strong>
            <p className="mt-1">
              Scores are calculated interactively using the
              validated historical synthetic dataset.
              No AI calls or database writes.
              Brand-fit answers and rationale are hypothetical
              business assessments, not verified capabilities.
              Export your report to retain it.
            </p>
            <Link href="/demo/dashboard"
              className="mt-2 inline-block underline">
              Explore source dashboard
            </Link>
          </section>
        ) : (
          <Link href="/demo/gaps"
            className="inline-block text-sm text-teal-700 underline">
            Preview public Gap Finder
          </Link>
        )}

        <section className="bg-white p-4 rounded-xl shadow-sm border flex flex-wrap gap-6 items-end">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold uppercase text-slate-500">Target Brand</label>
            <select value={targetBrand} onChange={e => {setTargetBrand(e.target.value); setBrandFitMap({}); setSavedId("");}} className="border rounded p-2 text-sm min-w-[150px]">
              {brands.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold uppercase text-slate-500">Language</label>
            <select value={language} onChange={e => {setLanguage(e.target.value); setBrandFitMap({}); setSavedId("");}} className="border rounded p-2 text-sm min-w-[150px]">
              <option value="All">All Languages</option>
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="hinglish">Hinglish</option>
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold uppercase text-slate-500">Weights (Must sum to 100)</label>
            <div className="flex flex-wrap gap-3 items-end">
              {([ ["frequency", "Frequency"], ["frustration", "Frustration"], ["competitor", "Competitor weakness"], ["brandFit", "Brand fit"] ] as const).map(([key,label]) => <label key={key} className="text-xs text-slate-600 flex flex-col gap-1">{label}<input type="number" min="0" max="100" step="1" value={weights[key]} onChange={e => {setWeights(w => ({...w, [key]: Number(e.target.value)})); setSavedId("");}} className="border rounded p-2 w-24" /></label>)}
              <button onClick={() => {setWeights({ frequency: 30, frustration: 25, competitor: 25, brandFit: 20 }); setSavedId("");}} className="text-sm text-teal-700">Reset</button>
            </div>
            {!weightsValid && <p className="text-xs text-red-500 font-medium mt-1">Current sum: {weightSum}. Use whole numbers 0–100 totaling 100.</p>}
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="competitor-minimum" className="text-xs font-semibold uppercase text-slate-500">Minimum relevant records per competitor</label>
            <select id="competitor-minimum" value={competitorMinimum} onChange={e => {setCompetitorMinimum(Number(e.target.value)); setSavedId("");}} className="border rounded p-2 text-sm">
              {Array.from({length: MAX_COMPETITOR_MINIMUM - 2}, (_, i) => i + 3).map(n => <option key={n} value={n}>{n}{n === DEFAULT_COMPETITOR_MINIMUM ? " (default)" : n === 3 ? " (legacy)" : ""}</option>)}
            </select>
            <p className="max-w-xs text-xs text-slate-600">Counts complaints, wishes and praise for this theme; both competitors must qualify.</p>
          </div>
        </section>

        <section className="rounded-xl bg-white border p-4 text-sm space-y-2">
          <p>{activeData.length} linked records · {getValidData(activeData).length} valid labels · {quality.excessRepeatedTexts} excess repeated texts in this scope.</p>
          <p className="text-amber-800">Record-based synthetic scores; repeated texts are not independent evidence. Brand fit is a human assumption, not proof of feasibility.</p>
          <p>Evidence-only scores exclude brand fit and divide by the sum of the three evidence weights. A score is withheld if minimum evidence requirements fail or all evidence weights are zero.</p>
          <p>Confidence describes sample support, not statistical certainty: stronger support requires at least 20 valid labels per brand, 10 unmet records for the theme and at least 10 relevant records per competitor (or your higher selected minimum). Otherwise eligible scores have limited support. Synthetic and related reviews are not independent market evidence.</p>
          {recorded && (
            <p>
              {demoCoverage(activeData).invalidSchema} schema exclusions
              {" · "}
              {demoCoverage(activeData).invalidEvidence} evidence exclusions.
              Unequal validation coverage may affect comparisons.
            </p>
          )}
          {!recorded && language !== "All" && <p>Language filters are preview-only. Select All Languages to save a report and use it in the agents.</p>}
          {error && <p role="alert" className="text-red-700">{error}</p>}
          {savedId && <p className="break-all">Saved report: {savedId} · <Link href={`/agents?report=${encodeURIComponent(savedId)}`} className="text-teal-700 underline">Open agents</Link></p>}
        </section>
        {ranked.length === 0 && <section className="rounded-xl border bg-white p-8"><h3 className="font-semibold">Full Score Ranking</h3><p className="mt-2 text-slate-600">{!weightsValid ? "Correct the weights to calculate scores." : "Complete all four Yes/No brand-fit answers and explain your assumption rationale for an eligible theme. Insufficient evidence cannot be overridden."}</p></section>}
        {ranked.length > 0 && (
          <div className="bg-white p-4 rounded-xl shadow-sm border">
            <h3 className="font-semibold mb-4">Full Score Ranking</h3>
            <div className="h-72"><ResponsiveContainer width="100%" height="100%">
              <BarChart data={gaps.filter(g => g.finalScore !== null)}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="theme" fontSize={12} />
                <YAxis domain={[0, 100]} fontSize={12} />
                <Tooltip />
                <Bar dataKey="finalScore" fill="#0d9488" radius={[4,4,0,0]} />
              </BarChart>
            </ResponsiveContainer></div>
          </div>
        )}

        <div className="grid gap-6">
          {gaps.map((g) => {
            const fit = brandFitMap[g.theme] || { needs: null, positioning: null, operations: null, commercial: null, rationale: "" };
            const setFit = (k: keyof BrandFit, v: boolean | null | string) => { if (g.suff.valid) {setBrandFitMap(old => ({ ...old, [g.theme]: { ...fit, [k]: v } })); setSavedId("");} };

            return (
              <div key={g.theme} className="bg-white rounded-xl shadow-sm border overflow-hidden">
                <div className="p-4 bg-slate-50 border-b flex justify-between items-center">
                  <div>
                    <h3 className="font-bold text-lg capitalize">{g.theme}</h3>
                    <p className="text-xs text-slate-500">{!g.suff.valid ? "Unranked (Insufficient evidence)" : g.fitScore === null ? "Eligible — awaiting assessment" : "Assessment complete"}</p>
                  </div>
                  <div className="text-right">
                    <p className={`text-2xl font-bold ${g.priority === 'High' ? 'text-teal-600' : g.priority === 'Moderate' ? 'text-amber-500' : 'text-slate-500'}`}>
                      {g.finalScore !== null ? g.finalScore.toFixed(2) : "N/A"}
                    </p>
                    <p className="text-xs uppercase font-semibold text-slate-500">Full score · {g.priority}</p>
                    <p className="mt-2 text-lg font-semibold text-slate-700">{g.evidenceScore?.toFixed(2) ?? "N/A"}</p>
                    <p className="text-xs text-slate-600">Evidence-only score</p>
                  </div>
                </div>

                <div className="p-4 grid md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <p className="text-sm font-medium">Evidence confidence: {g.confidence}</p>
                    <details className="text-sm">
                      <summary className="font-semibold cursor-pointer">Frequency ({weights.frequency}%): {g.freq.score?.toFixed(1) ?? "N/A"} · total n={g.sampleSizes.frequency} across brands</summary>
                      <ul className="mt-2 pl-4 text-xs text-slate-600 list-disc">
                        {g.freq.details.map((d: FrequencyDetail) => <li key={d.brand}>{d.brand}: {d.unmet}/{d.classified} ({d.freq?.toFixed(1)}%)</li>)}
                      </ul>
                    </details>
                    <details className="text-sm">
                      <summary className="font-semibold cursor-pointer">Frustration ({weights.frustration}%): {g.frust.score?.toFixed(1) ?? "N/A"} · n={g.sampleSizes.frustration}</summary>
                      <ul className="mt-2 pl-4 text-xs text-slate-600 list-disc">
                        <li>Mild: {g.frust.details.counts.mild}</li>
                        <li>Moderate: {g.frust.details.counts.moderate}</li>
                        <li>Severe: {g.frust.details.counts.severe}</li>
                        <li>Missing: {g.frust.details.counts.missing}</li>
                      </ul>
                    </details>
                    <details className="text-sm">
                      <summary className="font-semibold cursor-pointer">Competitor Weakness ({weights.competitor}%): {g.comp.score?.toFixed(1) ?? "N/A"} · {g.sampleSizes.competitors.map(d => `${d.brand}: n=${d.n}`).join("; ")}</summary>
                      <ul className="mt-2 pl-4 text-xs text-slate-600 list-disc">
                        {g.comp.details.map((d: CompetitorDetail) => <li key={d.brand}>{d.brand}: U={d.u}, P={d.p}, n={d.u+d.p} ({d.weakness === null ? "N/A" : `${d.weakness.toFixed(1)}%`})</li>)}
                      </ul>
                    </details>
                    {recorded && (
                      <details className="text-sm">
                        <summary className="font-semibold cursor-pointer">
                          Source evidence ({demoEvidence(activeData, g.theme).length} records)
                        </summary>
                        <div className="mt-2 max-h-72 space-y-3 overflow-auto">
                          {demoEvidence(activeData, g.theme).map(r => (
                            <div key={r.review_id}
                              className="rounded-lg border p-3 text-xs">
                              <p className="font-semibold">
                                {r.review_id} · {r.brand} · {r.language}
                              </p>
                              <p className="mt-1 capitalize">
                                {r.type} · {r.sentiment}
                              </p>
                              <p className="mt-2">{r.review_text}</p>
                              <p className="mt-2 italic text-slate-600">
                                Excerpt: {r.evidence_quote}
                              </p>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                    {!g.suff.valid && <div className="text-xs text-red-500 mt-2"><strong>Missing Evidence:</strong> {g.suff.reasons.join(" | ")}</div>}
                  </div>

                  <div className="bg-slate-50 p-4 rounded-lg border text-sm">
                    <h4 className="font-semibold mb-2">Brand Fit Assessment ({weights.brandFit}%) · {([fit.needs,fit.positioning,fit.operations,fit.commercial].filter(v => v !== null).length)}/4 human decisions</h4>
                    <p className="mb-2 text-xs text-slate-600">Four subjective criteria, not customer observations.</p>
                    <fieldset disabled={!g.suff.valid} className="space-y-3 disabled:opacity-50">
                      <legend className="sr-only">Brand fit assessment</legend>
                      {!g.suff.valid && <p className="text-slate-600">Unavailable until evidence is sufficient.</p>}
                      {([ ["needs", "Matches target needs", "Does this address a genuine customer need?"], ["positioning", "Matches brand positioning", "Is it consistent with the brand promise?"], ["operations", "Operationally feasible", "Can the brand deliver it?"], ["commercial", "Commercially feasible", "Can the economics work?"] ] as const).map(([key,label,help]) => <label key={key} className="block"><span className="font-medium">{label}</span><span className="block text-xs text-slate-600">{help}</span><select className="mt-1 w-full border rounded-lg" value={fit[key] === null ? "" : String(fit[key])} onChange={e => setFit(key, e.target.value === "" ? null : e.target.value === "true")}><option value="">Not assessed</option><option value="true">Yes</option><option value="false">No</option></select></label>)}
                      <label className="block">Assumption rationale<textarea className="mt-1 w-full border rounded-lg p-2" rows={2} maxLength={2000} value={fit.rationale} onChange={e => setFit("rationale",e.target.value)} placeholder="Explain what must be verified in a real business." /></label>
                    </fieldset>
                    {recorded && g.suff.valid && !fit.rationale.trim() && (
                      <p className="mt-2 text-xs text-amber-800">
                        An assumption rationale is required
                        before this opportunity can be ranked.
                      </p>
                    )}
                    {g.finalScore !== null && <p className="mt-3 text-xs text-slate-600">Weighted points: frequency {((g.freq.score ?? 0)*weights.frequency/100).toFixed(2)} + frustration {((g.frust.score ?? 0)*weights.frustration/100).toFixed(2)} + competitor {((g.comp.score ?? 0)*weights.competitor/100).toFixed(2)} + fit {((g.fitScore ?? 0)*weights.brandFit/100).toFixed(2)} = {g.finalScore.toFixed(2)}</p>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
}
