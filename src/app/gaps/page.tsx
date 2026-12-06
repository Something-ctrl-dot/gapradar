"use client";
import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { JoinedReview } from "@/lib/dashboard/types";
import { THEMES, calculateGapScores } from "@/lib/gaps/scoring";
import { Weights, BrandFit, FrequencyDetail, CompetitorDetail } from "@/lib/gaps/types";

export default function GapsPage() {
  const [data, setData] = useState<JoinedReview[]>([]);
  const [activeRunId, setActiveRunId] = useState<string>("");
  const [targetBrand, setTargetBrand] = useState("Sample Brand A");
  const [language, setLanguage] = useState("All");
  const [weights, setWeights] = useState<Weights>({ frequency: 30, frustration: 25, competitor: 25, brandFit: 20 });
  const [brandFitMap, setBrandFitMap] = useState<Record<string, BrandFit>>({});
  const [exporting, setExporting] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/dashboard")
      .then(res => res.json())
      .then(json => {
        setData(json.data || []);
        if (json.runs?.length > 0) setActiveRunId(json.runs[0].id);
        setLoading(false);
      });
  }, []);

  const activeData = useMemo(() => data.filter(r => language === "All" || r.language === language), [data, language]);
  const brands = Array.from(new Set(data.map(d => d.brand))).sort();

  const themesWithUnmet = useMemo(() => {
    const set = new Set<string>();
    activeData.forEach(r => {
      if (r.classification && (r.classification.type === "complaint" || r.classification.type === "wish")) {
        set.add(r.classification.theme);
      }
    });
    return THEMES.filter(t => set.has(t));
  }, [activeData]);

  const weightSum = weights.frequency + weights.frustration + weights.competitor + weights.brandFit;

  const gaps = useMemo(() => {
    return themesWithUnmet.map(theme => {
      const fit = brandFitMap[theme] || { needs: null, positioning: null, operations: null, commercial: null, rationale: "" };
      return calculateGapScores(theme, activeData, targetBrand, brands, weights, fit);
    }).sort((a, b) => {
      if (a.finalScore === null && b.finalScore === null) return 0;
      if (a.finalScore === null) return 1;
      if (b.finalScore === null) return -1;
      return b.finalScore - a.finalScore;
    });
  }, [themesWithUnmet, activeData, targetBrand, brands, weights, brandFitMap]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await fetch("/api/gaps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ run_id: activeRunId, target_brand: targetBrand, weights, brand_fit: brandFitMap })
      });
      if (!res.ok) throw new Error("Export failed");
      const json = await res.json();
      const blob = new Blob([JSON.stringify({ run_id: activeRunId, target_brand: targetBrand, weights, results: json.results }, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "gap-report.json"; a.click();
    } catch {
      alert("Failed to save/export report.");
    } finally {
      setExporting(false);
    }
  };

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
          <button onClick={handleExport} disabled={exporting} className="px-4 py-2 bg-slate-900 text-white rounded-lg text-sm disabled:opacity-50">Save & Export Report</button>
        </header>

        <section className="bg-white p-4 rounded-xl shadow-sm border flex flex-wrap gap-6 items-end">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold uppercase text-slate-500">Target Brand</label>
            <select value={targetBrand} onChange={e => setTargetBrand(e.target.value)} className="border rounded p-2 text-sm min-w-[150px]">
              {brands.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold uppercase text-slate-500">Language</label>
            <select value={language} onChange={e => setLanguage(e.target.value)} className="border rounded p-2 text-sm min-w-[150px]">
              <option value="All">All Languages</option>
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="hinglish">Hinglish</option>
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold uppercase text-slate-500">Weights (Must sum to 100)</label>
            <div className="flex gap-2 items-center">
              <input type="number" min="0" max="100" value={weights.frequency} onChange={e => setWeights({...weights, frequency: parseInt(e.target.value) || 0})} className="border rounded p-2 text-sm w-16" placeholder="Freq" />
              <input type="number" min="0" max="100" value={weights.frustration} onChange={e => setWeights({...weights, frustration: parseInt(e.target.value) || 0})} className="border rounded p-2 text-sm w-16" placeholder="Frust" />
              <input type="number" min="0" max="100" value={weights.competitor} onChange={e => setWeights({...weights, competitor: parseInt(e.target.value) || 0})} className="border rounded p-2 text-sm w-16" placeholder="Comp" />
              <input type="number" min="0" max="100" value={weights.brandFit} onChange={e => setWeights({...weights, brandFit: parseInt(e.target.value) || 0})} className="border rounded p-2 text-sm w-16" placeholder="Fit" />
              <button onClick={() => setWeights({ frequency: 30, frustration: 25, competitor: 25, brandFit: 20 })} className="text-xs text-teal-600 hover:underline">Reset</button>
            </div>
            {weightSum !== 100 && <p className="text-xs text-red-500 font-medium mt-1">Current sum: {weightSum}. Must equal 100 to calculate.</p>}
          </div>
        </section>

        {gaps.length > 0 && (
          <div className="bg-white p-4 rounded-xl shadow-sm border h-64">
            <h3 className="font-semibold mb-4">Gap Ranking</h3>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={gaps.filter(g => g.finalScore !== null)}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="theme" fontSize={12} />
                <YAxis domain={[0, 100]} fontSize={12} />
                <Tooltip />
                <Bar dataKey="finalScore" fill="#0d9488" radius={[4,4,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="grid gap-6">
          {gaps.map((g) => {
            const fit = brandFitMap[g.theme] || { needs: null, positioning: null, operations: null, commercial: null, rationale: "" };
            const setFit = (k: keyof BrandFit, v: boolean) => setBrandFitMap({ ...brandFitMap, [g.theme]: { ...fit, [k]: v } });

            return (
              <div key={g.theme} className="bg-white rounded-xl shadow-sm border overflow-hidden">
                <div className="p-4 bg-slate-50 border-b flex justify-between items-center">
                  <div>
                    <h3 className="font-bold text-lg capitalize">{g.theme}</h3>
                    <p className="text-xs text-slate-500">{g.suff.valid ? "Eligible for ranking" : "Unranked (Insufficient evidence)"}</p>
                  </div>
                  <div className="text-right">
                    <p className={`text-2xl font-bold ${g.priority === 'High' ? 'text-teal-600' : g.priority === 'Moderate' ? 'text-amber-500' : 'text-slate-500'}`}>
                      {g.finalScore !== null ? g.finalScore.toFixed(2) : "N/A"}
                    </p>
                    <p className="text-xs uppercase font-semibold text-slate-500">{g.priority}</p>
                  </div>
                </div>
                
                <div className="p-4 grid md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <details className="text-sm">
                      <summary className="font-semibold cursor-pointer">Frequency ({weights.frequency}%): {g.freq.score?.toFixed(1) || "N/A"}</summary>
                      <ul className="mt-2 pl-4 text-xs text-slate-600 list-disc">
                        {g.freq.details.map((d: FrequencyDetail) => <li key={d.brand}>{d.brand}: {d.unmet}/{d.classified} ({d.freq?.toFixed(1)}%)</li>)}
                      </ul>
                    </details>
                    <details className="text-sm">
                      <summary className="font-semibold cursor-pointer">Frustration ({weights.frustration}%): {g.frust.score?.toFixed(1) || "N/A"}</summary>
                      <ul className="mt-2 pl-4 text-xs text-slate-600 list-disc">
                        <li>Mild: {g.frust.details.counts.mild}</li>
                        <li>Moderate: {g.frust.details.counts.moderate}</li>
                        <li>Severe: {g.frust.details.counts.severe}</li>
                        <li>Missing: {g.frust.details.counts.missing}</li>
                      </ul>
                    </details>
                    <details className="text-sm">
                      <summary className="font-semibold cursor-pointer">Competitor Weakness ({weights.competitor}%): {g.comp.score?.toFixed(1) || "N/A"}</summary>
                      <ul className="mt-2 pl-4 text-xs text-slate-600 list-disc">
                        {g.comp.details.map((d: CompetitorDetail) => <li key={d.brand}>{d.brand}: U={d.u}, P={d.p} ({d.weakness?.toFixed(1) || "N/A"}%)</li>)}
                      </ul>
                    </details>
                    {!g.suff.valid && <div className="text-xs text-red-500 mt-2"><strong>Missing Evidence:</strong> {g.suff.reasons.join(" | ")}</div>}
                  </div>

                  <div className="bg-slate-50 p-4 rounded-lg border text-sm">
                    <h4 className="font-semibold mb-2">Brand Fit Assessment ({weights.brandFit}%)</h4>
                    <div className="space-y-2">
                      <label className="flex items-center gap-2">
                        <input type="checkbox" checked={fit.needs === true} onChange={e => setFit('needs', e.target.checked)} /> Matches target needs
                      </label>
                      <label className="flex items-center gap-2">
                        <input type="checkbox" checked={fit.positioning === true} onChange={e => setFit('positioning', e.target.checked)} /> Matches brand positioning
                      </label>
                      <label className="flex items-center gap-2">
                        <input type="checkbox" checked={fit.operations === true} onChange={e => setFit('operations', e.target.checked)} /> Operationally feasible
                      </label>
                      <label className="flex items-center gap-2">
                        <input type="checkbox" checked={fit.commercial === true} onChange={e => setFit('commercial', e.target.checked)} /> Commercially feasible
                      </label>
                    </div>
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
