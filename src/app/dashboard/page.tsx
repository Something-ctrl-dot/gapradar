"use client";
import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { JoinedReview, DashboardRun, Filters } from "@/lib/dashboard/types";
import { filterData, calculateKPIs, getBrandComparison, getSentimentDistribution, getThemeDistribution, getSeverityDistribution, getMarketingInsights } from "@/lib/dashboard/metrics";

export default function DashboardPage() {
  const [runs, setRuns] = useState<DashboardRun[]>([]);
  const [data, setData] = useState<JoinedReview[]>([]);
  const [activeRunId, setActiveRunId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Filters>({ brand: "All", language: "All", sentiment: "All", type: "All", theme: "All", severity: "All" });

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const res = await fetch(`/api/dashboard`);
        const json = await res.json();
        if (ignore) return;
        if (json.error) throw new Error(json.error);
        setRuns(json.runs || []);
        setData(json.data || []);
        if (json.runs?.length > 0) setActiveRunId(json.runs[0].id);
      } catch (err) {
        if (!ignore) setError(err instanceof Error ? err.message : "Unknown error");
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    load();
    return () => { ignore = true; };
  }, []);

  const handleRunChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    setActiveRunId(val);
    setLoading(true);
    try {
      const res = await fetch(`/api/dashboard?runId=${val}`);
      const json = await res.json();
      if (json.error) throw new Error(json.error);
      setRuns(json.runs || []);
      setData(json.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const filteredData = useMemo(() => filterData(data, filters), [data, filters]);
  const kpis = useMemo(() => calculateKPIs(filteredData), [filteredData]);
  const brandComparison = useMemo(() => getBrandComparison(filteredData), [filteredData]);
  const sentimentDist = useMemo(() => getSentimentDistribution(filteredData), [filteredData]);
  const themeDist = useMemo(() => getThemeDistribution(filteredData), [filteredData]);
  const sevDist = useMemo(() => getSeverityDistribution(filteredData), [filteredData]);
  const insights = useMemo(() => getMarketingInsights(filteredData), [filteredData]);

  const searchedData = useMemo(() => {
    if (!search) return filteredData;
    const lower = search.toLowerCase();
    return filteredData.filter(r => r.review_text.toLowerCase().includes(lower) || r.review_id.toLowerCase().includes(lower));
  }, [filteredData, search]);

  if (loading && runs.length === 0) return <div className="p-12 text-center text-slate-500">Loading dashboard...</div>;
  if (error) return <div className="p-12 text-center text-red-500">Error: {error}</div>;
  if (runs.length === 0) return (
    <div className="p-12 text-center text-slate-500">
      <p>No saved analysis runs found.</p>
      <Link href="/analysis" className="text-teal-600 hover:underline mt-2 inline-block">Go to Analysis Page</Link>
    </div>
  );

  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-8 text-slate-950">
      <div className="mx-auto max-w-7xl space-y-6">
        
        {/* Header & Run Selector */}
        <header className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 border-b border-slate-200 pb-4">
          <div>
            <Link href="/" className="text-sm font-medium text-teal-600 hover:underline">&larr; Back to Home</Link>
            <h1 className="text-3xl font-bold mt-2">Marketing Intelligence</h1>
            <p className="text-sm text-slate-500">Based on genuine AI classifications and synthetic reviews.</p>
          </div>
          <div className="flex flex-col gap-2 w-full md:w-auto">
            <label className="text-xs font-semibold uppercase text-slate-500">Select Analysis Run</label>
            <select value={activeRunId} onChange={handleRunChange} className="border rounded-lg p-2 text-sm bg-white min-w-[300px]">
              {runs.map(r => (
                <option key={r.id} value={r.id}>
                  {new Date(r.created_at).toLocaleDateString()} | {r.provider} | {r.completed_reviews}/{r.total_reviews} reviews ({r.status})
                </option>
              ))}
            </select>
          </div>
        </header>

        {/* Filters */}
        <section className="bg-white p-4 rounded-xl shadow-sm border flex flex-wrap gap-4 items-end">
          {["brand", "language", "sentiment", "type", "theme", "severity"].map(key => (
            <div key={key} className="flex-1 min-w-[120px]">
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">{key}</label>
              <select 
                value={filters[key as keyof Filters]} 
                onChange={e => setFilters({...filters, [key]: e.target.value})}
                className="w-full border rounded p-2 text-sm"
              >
                <option value="All">All</option>
                {key === "brand" && Array.from(new Set(data.map(d => d.brand))).map(b => <option key={b} value={b}>{b}</option>)}
                {key === "language" && ["en", "hi", "hinglish"].map(l => <option key={l} value={l}>{l}</option>)}
                {key === "sentiment" && ["positive", "neutral", "negative", "mixed"].map(s => <option key={s} value={s}>{s}</option>)}
                {key === "type" && ["complaint", "praise", "wish", "question"].map(t => <option key={t} value={t}>{t}</option>)}
                {key === "theme" && ["taste", "price", "quantity", "packaging", "freshness", "nutrition", "ingredients", "availability", "texture", "convenience", "other"].map(t => <option key={t} value={t}>{t}</option>)}
                {key === "severity" && ["mild", "moderate", "severe"].map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          ))}
          <button onClick={() => setFilters({ brand: "All", language: "All", sentiment: "All", type: "All", theme: "All", severity: "All" })} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-sm font-medium rounded transition">Reset</button>
        </section>

        {/* KPIs */}
        <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-xl shadow-sm border">
            <p className="text-xs font-medium text-slate-500">Coverage</p>
            <p className="text-2xl font-bold">{kpis.coverage !== null ? `${kpis.coverage.toFixed(1)}%` : "N/A"}</p>
            <p className="text-xs text-slate-400">{kpis.classified} / {kpis.total} classified</p>
          </div>
          <div className="bg-white p-4 rounded-xl shadow-sm border">
            <p className="text-xs font-medium text-slate-500">Avg Rating (All)</p>
            <p className="text-2xl font-bold">{kpis.avgRating !== null ? `${kpis.avgRating.toFixed(1)} / 5` : "N/A"}</p>
            <p className="text-xs text-slate-400">N={kpis.total}</p>
          </div>
          <div className="bg-white p-4 rounded-xl shadow-sm border">
            <p className="text-xs font-medium text-slate-500">Positive Sentiment</p>
            <p className="text-2xl font-bold text-teal-600">{kpis.posPercent !== null ? `${kpis.posPercent.toFixed(1)}%` : "N/A"}</p>
            <p className="text-xs text-slate-400">N={kpis.classified} classified</p>
          </div>
          <div className="bg-white p-4 rounded-xl shadow-sm border">
            <p className="text-xs font-medium text-slate-500">Unmet Needs</p>
            <p className="text-2xl font-bold text-amber-600">{kpis.unmetSignals}</p>
            <p className="text-xs text-slate-400">Complaints + Wishes</p>
          </div>
        </section>

        {/* Charts Grid */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-4 rounded-xl shadow-sm border">
            <h3 className="font-semibold mb-4">Brand-wise Average Rating</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={brandComparison.filter(b => b.avgRating !== null)}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="brand" fontSize={12} />
                  <YAxis domain={[0, 5]} fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="avgRating" fill="#0d9488" radius={[4,4,0,0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl shadow-sm border">
            <h3 className="font-semibold mb-4">Sentiment Distribution by Brand (%)</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sentimentDist}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="brand" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Legend wrapperStyle={{fontSize: '12px'}} />
                  <Bar dataKey="positive" stackId="a" fill="#0d9488" />
                  <Bar dataKey="neutral" stackId="a" fill="#94a3b8" />
                  <Bar dataKey="negative" stackId="a" fill="#ef4444" />
                  <Bar dataKey="mixed" stackId="a" fill="#f59e0b" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl shadow-sm border">
            <h3 className="font-semibold mb-4">Unmet Need Themes</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={themeDist} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" fontSize={12} />
                  <YAxis dataKey="theme" type="category" fontSize={12} width={80} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0d9488" radius={[0,4,4,0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl shadow-sm border">
            <h3 className="font-semibold mb-4">Complaint Severity</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sevDist}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="severity" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#f59e0b" radius={[4,4,0,0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        {/* Comparison Table */}
        <section className="bg-white rounded-xl shadow-sm border overflow-hidden">
          <div className="p-4 border-b">
            <h3 className="font-semibold">Brand Comparison</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b">
                <tr>
                  <th className="p-3">Brand</th><th className="p-3">Coverage</th><th className="p-3">Avg Rating</th>
                  <th className="p-3">Positive %</th><th className="p-3">Complaint %</th><th className="p-3">Top Unmet Theme</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {brandComparison.map(b => (
                  <tr key={b.brand} className="hover:bg-slate-50">
                    <td className="p-3 font-medium">{b.brand}</td>
                    <td className="p-3">{b.coverage !== null ? `${b.coverage.toFixed(1)}%` : "N/A"} <span className="text-xs text-slate-400">({b.classified}/{b.total})</span></td>
                    <td className="p-3">{b.avgRating !== null ? b.avgRating.toFixed(1) : "N/A"}</td>
                    <td className="p-3 text-teal-600">{b.posPercent !== null ? `${b.posPercent.toFixed(1)}%` : "N/A"}</td>
                    <td className="p-3 text-red-500">{b.compPercent !== null ? `${b.compPercent.toFixed(1)}%` : "N/A"}</td>
                    <td className="p-3 capitalize">{b.topComplaintTheme}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Insights */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-blue-50 border border-blue-200 p-4 rounded-xl">
            <p className="text-xs font-bold text-blue-800 uppercase">Top Complaint Theme</p>
            <p className="text-xl font-semibold capitalize mt-1">{insights.complaintTheme}</p>
          </div>
          <div className="bg-purple-50 border border-purple-200 p-4 rounded-xl">
            <p className="text-xs font-bold text-purple-800 uppercase">Top Wish Theme</p>
            <p className="text-xl font-semibold capitalize mt-1">{insights.wishTheme}</p>
          </div>
          <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl">
            <p className="text-xs font-bold text-amber-800 uppercase">Highest Complaint Rate Brand</p>
            <p className="text-xl font-semibold mt-1">{insights.highestComplaintBrand} <span className="text-xs font-normal text-amber-700">(min. 10 reviews)</span></p>
          </div>
        </section>

        {/* Evidence Table */}
        <section className="bg-white rounded-xl shadow-sm border overflow-hidden">
          <div className="p-4 border-b flex justify-between items-center bg-slate-50">
            <h3 className="font-semibold">Evidence Explorer</h3>
            <input type="text" placeholder="Search reviews..." value={search} onChange={e => setSearch(e.target.value)} className="border rounded-lg px-3 py-1.5 text-sm w-64" />
          </div>
          <div className="overflow-x-auto max-h-[500px]">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b sticky top-0 z-10">
                <tr>
                  <th className="p-3">Brand</th><th className="p-3">Lang</th><th className="p-3">Review Text</th>
                  <th className="p-3">Sentiment</th><th className="p-3">Type</th><th className="p-3">Theme</th><th className="p-3">Evidence</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {searchedData.map((r, i) => (
                  <tr key={i} className="hover:bg-slate-50">
                    <td className="p-3 font-medium">{r.brand}</td>
                    <td className="p-3 uppercase text-xs">{r.language}</td>
                    <td className="p-3 max-w-xs text-slate-600">{r.review_text}</td>
                    <td className="p-3 capitalize">{r.classification?.sentiment || "N/A"}</td>
                    <td className="p-3 capitalize">{r.classification?.type || "N/A"}</td>
                    <td className="p-3 capitalize">{r.classification?.theme || "N/A"}</td>
                    <td className="p-3 text-slate-500 italic max-w-xs truncate" title={r.classification?.evidence_quote}>
                      {r.classification?.evidence_quote ? `"${r.classification.evidence_quote}"` : "N/A"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

      </div>
    </main>
  );
}
