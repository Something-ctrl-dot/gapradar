"use client";
import { useState, useEffect } from "react";
import Link from "next/link";

type AnalystOut = Record<string, unknown>;
type StrategistOut = { actions?: Array<Record<string, unknown>> };
type CriticOut = { overall_verdict?: string; executive_summary?: string; issues?: Array<Record<string, unknown>> };
type AgentRun = {
  id: string;
  theme: string;
  stage: string;
  status: string;
  analyst_output: AnalystOut | null;
  original_strategist_output: StrategistOut | null;
  revised_strategist_output: StrategistOut | null;
  critic1_output: CriticOut | null;
  critic2_output: CriticOut | null;
  revision_count: number;
  approval_status: string;
  approval_reason: string | null;
};

export default function AgentsPage() {
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [current, setCurrent] = useState<AgentRun | null>(null);
  const [gapReportId, setGapReportId] = useState("");
  const [theme, setTheme] = useState("freshness");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  const refresh = () => fetch("/api/agents").then(r => r.json()).then(d => setRuns(Array.isArray(d) ? d : []));
  useEffect(() => { refresh(); }, []);

  const run = async () => {
    setLoading(true); setError(null);
    try {
      const res = await fetch("/api/agents", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ gapReportId, theme }) });
      const json = await res.json();
      if (json.error) throw new Error(json.error);
      setCurrent(json);
      refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Error"); }
    finally { setLoading(false); }
  };

  const decide = async (decision: "approved" | "rejected") => {
    if (!current) return;
    const res = await fetch("/api/agents/approve", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ runId: current.id, decision, reason }) });
    const json = await res.json();
    if (json.error) alert(json.error);
    else { refresh(); setCurrent({ ...current, approval_status: decision }); }
  };

  const exportJson = () => {
    if (!current) return;
    const blob = new Blob([JSON.stringify(current, null, 2)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `agent-run-${current.id}.json`; a.click();
  };

  const canApprove = current?.stage === "awaiting_approval" && current?.status === "done" && current?.approval_status === "pending";
   const isBlocked = current?.stage === "blocked";

  return (
    <main className="min-h-screen bg-slate-50 p-8 text-slate-950">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="border-b pb-4 flex justify-between items-end">
          <div>
            <Link href="/" className="text-sm text-teal-600 hover:underline">&larr; Home</Link>
            <h1 className="text-3xl font-bold mt-2">Agent Workflow</h1>
            <p className="text-sm text-slate-500">Analyst → Strategist → Critic → Human Approval</p>
          </div>
          <div className="flex gap-2">
            <span className="text-xs font-bold text-amber-700 bg-amber-50 px-3 py-1 rounded border border-amber-200">SYNTHETIC SAMPLE</span>
            <span className="text-xs font-bold text-blue-700 bg-blue-50 px-3 py-1 rounded border border-blue-200">LIVE AI</span>
          </div>
        </header>

        <section className="bg-white p-4 rounded-xl shadow-sm border flex gap-4 items-end">
          <div className="flex-1"><label className="block text-xs font-semibold uppercase text-slate-500">Gap Report ID</label><input value={gapReportId} onChange={e => setGapReportId(e.target.value)} className="w-full border rounded p-2 text-sm" placeholder="UUID" /></div>
          <div className="w-40"><label className="block text-xs font-semibold uppercase text-slate-500">Theme</label><input value={theme} onChange={e => setTheme(e.target.value)} className="w-full border rounded p-2 text-sm" /></div>
          <button onClick={run} disabled={loading} className="px-6 py-2 bg-teal-600 text-white rounded-lg disabled:opacity-50">{loading ? "Running..." : "Run Workflow"}</button>
        </section>

        {error && <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg">{error}</div>}

        {current && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="bg-white p-4 rounded-xl border"><p className="text-xs font-semibold uppercase text-slate-500">Stage</p><p className="text-xl font-bold">{current.stage}</p></div>
              <div className="bg-white p-4 rounded-xl border"><p className="text-xs font-semibold uppercase text-slate-500">Status</p><p className="text-xl font-bold">{current.status}</p></div>
              <div className="bg-white p-4 rounded-xl border">
    <p className="text-xs font-semibold uppercase text-slate-500">Approval</p>
    {current.stage === 'blocked' ? (
      <p className="text-xl font-bold text-red-600">BLOCKED</p>
    ) : current.stage === 'awaiting_approval' ? (
      <p className="text-xl font-bold text-amber-600">AWAITING APPROVAL</p>
    ) : (
      <p className="text-xl font-bold">{current.approval_status}</p>
    )}
  </div>
            </div>

            {current.critic1_output && (
              <div className="bg-white p-4 rounded-xl border">
                <h3 className="font-bold mb-2">
                  Critic Verdict (v1):{" "}
                  <span className={
                    current.critic1_output.overall_verdict === 'pass' ? 'text-green-600'
                    : current.critic1_output.overall_verdict === 'revise' ? 'text-amber-600'
                    : 'text-red-600'
                  }>
                    {String(current.critic1_output.overall_verdict ?? "unknown").toUpperCase()}
                  </span>
                </h3>
                <p className="text-sm mb-2">{String(current.critic1_output.executive_summary ?? "")}</p>
                {(current.critic1_output.issues ?? []).length > 0 && (
                  <div className="space-y-2">
                    {(current.critic1_output.issues ?? []).map((i, idx) => (
                      <div key={idx} className="bg-red-50 p-2 rounded text-xs">
                        <strong className={String(i.severity) === 'critical' ? 'uppercase text-red-700' : 'uppercase text-amber-700'}>
                          [{String(i.severity)}] {String(i.category)}:
                        </strong>{" "}
                        {String(i.problematic_claim)} — {String(i.required_correction)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {current.revised_strategist_output && (
              <div className="bg-white p-4 rounded-xl border">
                <h3 className="font-bold mb-2">Revised Strategist ({current.revised_strategist_output.actions?.length} actions)</h3>
                <pre className="text-xs bg-slate-50 p-4 rounded overflow-auto max-h-64">{JSON.stringify(current.revised_strategist_output, null, 2)}</pre>
              </div>
            )}

            {current.critic2_output && (
              <div className="bg-white p-4 rounded-xl border">
                <h3 className="font-bold mb-2">
                  Critic Verdict (v2):{" "}
                  <span className={current.critic2_output.overall_verdict === 'pass' ? 'text-green-600' : 'text-red-600'}>
                    {String(current.critic2_output.overall_verdict ?? "unknown").toUpperCase()}
                  </span>
                </h3>
                <p className="text-sm">{String(current.critic2_output.executive_summary ?? "")}</p>
              </div>
            )}

            <div className="bg-white p-4 rounded-xl border">
              <h3 className="font-bold mb-2">Approval</h3>
              {current.approval_status === "pending" ? (
                <div className="space-y-2">
                  <textarea value={reason} onChange={e => setReason(e.target.value)} placeholder="Reason (optional)" className="w-full border rounded p-2 text-sm" rows={2} />
                  <div className="flex gap-2">
                    <button onClick={() => decide("approved")} disabled={!canApprove} className="px-4 py-2 bg-green-600 text-white rounded-lg disabled:opacity-50">Approve</button>
                    <button onClick={() => decide("rejected")} disabled={!canApprove} className="px-4 py-2 bg-red-600 text-white rounded-lg disabled:opacity-50">Reject</button>
                    <button onClick={exportJson} className="px-4 py-2 bg-slate-900 text-white rounded-lg">Export JSON</button>
                  </div>
                </div>
              ) : (
                <div className="text-sm">
                  <p><strong>Decision:</strong> {current.approval_status}</p>
                  <p><strong>Reason:</strong> {current.approval_reason || "N/A"}</p>
                  <button onClick={exportJson} className="mt-2 px-4 py-2 bg-slate-900 text-white rounded-lg">Export JSON</button>
   {isBlocked && <p className="text-red-600 font-bold mt-2">This workflow was blocked by the Critic or Guardrails.</p>}
                </div>
              )}
            </div>
          </div>
        )}

        <section className="bg-white rounded-xl shadow-sm border overflow-hidden">
          <div className="p-4 border-b bg-slate-50"><h3 className="font-semibold">Workflow History</h3></div>
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b"><tr><th className="p-3">ID</th><th className="p-3">Theme</th><th className="p-3">Stage</th><th className="p-3">Status</th><th className="p-3">Approval</th></tr></thead>
            <tbody className="divide-y">{runs.map(r => (
              <tr key={r.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => setCurrent(r)}>
                <td className="p-3 font-mono text-xs">{r.id.slice(0, 8)}</td>
                <td className="p-3">{r.theme}</td>
                <td className="p-3">{r.stage}</td>
                <td className="p-3">{r.status}</td>
                <td className="p-3">{r.approval_status}</td>
              </tr>
            ))}</tbody>
          </table>
        </section>
      </div>
    </main>
  );
}
