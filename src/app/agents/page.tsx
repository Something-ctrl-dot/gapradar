"use client";
import { useState, useEffect } from "react";
import Link from "next/link";

type AgentRun = {
  id: string;
  theme: string;
  stage: string;
  status: string;
  analyst_output: Record<string, unknown> | null;
  strategist_output: Record<string, unknown> | null;
};

export default function AgentsPage() {
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [selectedReport, setSelectedReport] = useState<string>("");
  const [theme, setTheme] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [currentRun, setCurrentRun] = useState<AgentRun | null>(null);

  useEffect(() => {
    fetch("/api/agents").then(res => res.json()).then(data => setRuns(data || []));
  }, []);

  const handleRun = async () => {
    if (!selectedReport || !theme) return;
    setLoading(true);
    try {
      const res = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gapReportId: selectedReport, theme })
      });
      const json = await res.json();
      if (json.error) throw new Error(json.error);
      setCurrentRun(json);
      fetch("/api/agents").then(res => res.json()).then(data => setRuns(data || []));
    } catch (err) {
      alert(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 p-8 text-slate-950">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="border-b pb-4 flex justify-between items-end">
          <div>
            <Link href="/" className="text-sm text-teal-600 hover:underline">&larr; Back to Home</Link>
            <h1 className="text-3xl font-bold mt-2">Agent Workflow</h1>
            <p className="text-sm text-slate-500">Analyst → Strategist</p>
          </div>
          <span className="text-xs font-bold text-amber-700 bg-amber-50 px-3 py-1 rounded border border-amber-200">DRAFT — NOT CRITIC REVIEWED</span>
        </header>

        <section className="bg-white p-4 rounded-xl shadow-sm border space-y-4">
          <div className="flex gap-4 items-end">
            <div className="flex-1">
              <label className="block text-xs font-semibold uppercase text-slate-500">Gap Report ID</label>
              <input type="text" value={selectedReport} onChange={e => setSelectedReport(e.target.value)} className="w-full border rounded p-2 text-sm" placeholder="Paste Gap Report UUID" />
            </div>
            <div className="w-48">
              <label className="block text-xs font-semibold uppercase text-slate-500">Theme</label>
              <input type="text" value={theme} onChange={e => setTheme(e.target.value)} className="w-full border rounded p-2 text-sm" placeholder="e.g. freshness" />
            </div>
            <button onClick={handleRun} disabled={loading} className="px-6 py-2 bg-teal-600 text-white rounded-lg disabled:opacity-50">Run Agents</button>
          </div>
        </section>

        {currentRun && (
          <div className="grid md:grid-cols-2 gap-6">
            <div className="bg-white p-4 rounded-xl shadow-sm border">
              <h3 className="font-bold text-lg mb-2">Analyst Output</h3>
              <pre className="text-xs bg-slate-50 p-4 rounded overflow-auto max-h-96">{JSON.stringify(currentRun.analyst_output, null, 2)}</pre>
            </div>
            <div className="bg-white p-4 rounded-xl shadow-sm border">
              <h3 className="font-bold text-lg mb-2">Strategist Actions</h3>
              <pre className="text-xs bg-slate-50 p-4 rounded overflow-auto max-h-96">{JSON.stringify(currentRun.strategist_output, null, 2)}</pre>
            </div>
          </div>
        )}

        <section className="bg-white rounded-xl shadow-sm border overflow-hidden">
          <div className="p-4 border-b bg-slate-50"><h3 className="font-semibold">Workflow History</h3></div>
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b">
              <tr><th className="p-3">ID</th><th className="p-3">Theme</th><th className="p-3">Stage</th><th className="p-3">Status</th></tr>
            </thead>
            <tbody className="divide-y">
              {runs.map(r => (
                <tr key={r.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => setCurrentRun(r)}>
                  <td className="p-3 font-mono text-xs">{r.id.slice(0, 8)}...</td>
                  <td className="p-3">{r.theme}</td>
                  <td className="p-3"><span className="px-2 py-1 rounded text-xs font-bold bg-slate-100">{r.stage}</span></td>
                  <td className="p-3">{r.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </main>
  );
}
