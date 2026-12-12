"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";

type AnalystOut = Record<string, unknown>;
type StrategistOut = { actions?: Array<Record<string, unknown>> };
type CriticOut = { overall_verdict?: string; executive_summary?: string; issues?: Array<Record<string, unknown>> };
type AgentRun = {
  id: string;
  gap_report_id: string;
  updated_at: string;
  theme: string;
  stage: string;
  status: string;
  analyst_output: AnalystOut | null;
  original_strategist_output: StrategistOut | null;
  revised_strategist_output: StrategistOut | null;
  critic1_output: CriticOut | null;
  critic2_output: CriticOut | null;
  revision_count: number;
  resumable?: boolean;
  approval_status: string;
  approval_reason: string | null;
};

type SavedReport = {id:string; target_brand:string; created_at:string; themes:string[]};

function displayStatus(r: AgentRun) {
  return r.status === "running" && r.resumable
    ? "Interrupted - Ready to Resume"
    : r.status;
}

function effectiveDecision(r: AgentRun) {
  if (r.stage === "blocked" || r.status === "blocked") return "blocked";
  return r.approval_status;
}

const themes = [
  "taste", "price", "quantity", "packaging",
  "freshness", "nutrition", "ingredients",
  "availability", "texture", "convenience", "other"
];

function validReportId(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    .test(value.trim());
}

function OutputFields({ value }: { value: unknown }) {
  if (value === null || value === undefined || value === "") {
    return <p className="text-sm text-slate-500">Not provided</p>;
  }

  if (Array.isArray(value)) {
    if (!value.length) {
      return <p className="text-sm text-slate-500">None provided</p>;
    }

    return (
      <ul className="space-y-2 border-l-2 border-slate-200 pl-4">
        {value.map((item, index) => (
          <li key={index}>
            <OutputFields value={item} />
          </li>
        ))}
      </ul>
    );
  }

  if (typeof value === "object") {
    return (
      <div className="space-y-4">
        {Object.entries(value).map(([key, item]) => (
          <div key={key} className="space-y-1">
            <h4 className="text-sm font-semibold capitalize text-slate-700">
              {key.replace(/_/g, " ")}
            </h4>
            <OutputFields value={item} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">
      {String(value)}
    </p>
  );
}

export default function AgentsPage() {
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const pollActive = useRef(false);
  const [reports, setReports] = useState<SavedReport[]>([]);
  const [reportError, setReportError] = useState("");
  const [liveRun, setLiveRun] = useState<AgentRun | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [pollError, setPollError] = useState("");
  const [gapReportId, setGapReportId] = useState("");
  const report = reports.find(r=>r.id===gapReportId);
  const eligibleThemes = report?.themes ?? [];
  const [current, setCurrent] = useState<AgentRun | null>(null);
  const [theme, setTheme] = useState("freshness");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  const refresh = async () => {
    const res = await fetch("/api/agents", {cache:"no-store"}); const d = await res.json();
    if(!res.ok || !Array.isArray(d)) throw new Error(d.error || "Workflow history unavailable");
    setRuns(d); return d as AgentRun[];
  };
  useEffect(() => {
    let cancelled = false;

    const loadHistory = async () => {
      try {
        const res = await fetch("/api/agents");
        const data = await res.json();

        if (!res.ok || !Array.isArray(data)) {
          throw new Error(data.error || "Unable to load workflow history");
        }

        if (cancelled) return;

        setRuns(data);

        const report = new URLSearchParams(
          window.location.search
        ).get("report");

        if (report) setGapReportId(report);
      } catch (error) {
        if (!cancelled) {
          setError(
            error instanceof Error
              ? error.message
              : "Unable to load workflow history"
          );
        }
      }
    };

    void loadHistory();
    void (async()=>{
      try {
        const res=await fetch("/api/gaps", {cache:"no-store"});
        const data=await res.json();
        if(!res.ok || !Array.isArray(data)) throw new Error("Saved reports unavailable");
        if(cancelled) return;
        setReports(data);
        const id=new URLSearchParams(window.location.search).get("report");
        const chosen=data.find((r:SavedReport)=>r.id===id);
        if(chosen) {setGapReportId(chosen.id);setTheme(chosen.themes[0]??"");}
      } catch {if(!cancelled) setReportError("Saved reports could not load. Refresh the page.");}
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(()=>{
    if(!loading) return;
    let cancelled=false;
    let busy=false;
    const start=Date.now();
    const poll=async()=>{
      if(busy) return;
      busy=true;
      try {
        const res=await fetch("/api/agents",{cache:"no-store"});
        const data=await res.json();
        if(!res.ok || !Array.isArray(data)) throw new Error("Progress unavailable");
        if(cancelled || !pollActive.current) return;
        setRuns(data);
        setLiveRun(data.find((r:AgentRun)=>r.gap_report_id===gapReportId && r.theme===theme && Date.parse(r.updated_at)>=start-5000)??null);
        setPollError("");
      } catch {if(!cancelled && pollActive.current) setPollError("Progress refresh failed; the request may still be running.");}
      finally {busy=false;}
    };
    const timer=setInterval(()=>{setElapsed(Math.floor((Date.now()-start)/1000));void poll();},3000);
    void poll();
    return ()=>{cancelled=true;clearInterval(timer);};
  },[loading,gapReportId,theme]);

  const viewHistory = (saved: AgentRun) => {
    setCurrent(saved);
    setError(null);
    setReason("");
  };

  const run = async () => {
    if (loading || !validReportId(gapReportId) ||
        !themes.includes(theme) || !eligibleThemes.includes(theme)) {
      setError("Select a valid saved Gap Report ID and theme.");
      return;
    }

    setCurrent(null);
    setLiveRun(null); setElapsed(0); setPollError("");
    pollActive.current = true;
    setLoading(true); setError(null);
    try {
      const res = await fetch("/api/agents", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ gapReportId: gapReportId.trim(), theme }) });
      const json = await res.json();
      if (!res.ok || json.error) throw new Error(json.error || "Workflow failed");
      pollActive.current = false;
      const history = await refresh();
      const saved = history.find(r=>r.id===(json.runId || json.id));
      if (!saved) throw new Error("Workflow returned but saved record not found");
      if (saved.gap_report_id !== gapReportId ||
          saved.theme !== theme) {
        throw new Error("Returned workflow does not match the selected report and theme");
      }
      setCurrent(saved);
    } catch (e) { setError(
      e instanceof Error &&
      e.message.includes("truncated_output")
        ? "The AI response exceeded its output limit. Saved stages are preserved. Select the same report and theme to resume."
        : e instanceof Error ? e.message : "Workflow failed"
    ); pollActive.current = false;
    try {await refresh();} catch {/* Keep original error. */} }
    finally { pollActive.current = false; setLoading(false); }
  };

  const decide = async (decision: "approved" | "rejected") => {
    if (!current) return;
    const res = await fetch("/api/agents/approve", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ runId: current.id, decision, reason }) });
    const json = await res.json();
    if (json.error) alert(json.error);
    else { const history = await refresh(); setCurrent(history.find(r=>r.id===current.id) ?? {...current, approval_status:decision}); }
  };

  const exportJson = () => {
    if (!current) return;
    const safe = {...current} as AgentRun & {lock_token?:string;lock_acquired_at?:string};
    delete safe.lock_token; delete safe.lock_acquired_at;
    const blob = new Blob([JSON.stringify(safe, null, 2)], { type: "application/json" });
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
            <p className="text-sm text-slate-500">Analyst → Strategist → Critic → Human Approval. Saved runs are historical outputs, not approved recommendations.</p>
          </div>
          <div className="flex gap-2">
            <span className="text-xs font-bold text-amber-700 bg-amber-50 px-3 py-1 rounded border border-amber-200">SYNTHETIC SAMPLE</span>
            <span className="text-xs font-bold text-blue-700 bg-blue-50 px-3 py-1 rounded border border-blue-200">LOCAL AI / SAVED HISTORY</span>
          </div>
        </header>

        <section className="bg-white p-4 rounded-xl shadow-sm border flex gap-4 items-end">
          <div className="flex-1"><label className="block text-xs font-semibold uppercase text-slate-500">Saved Gap Report</label><select value={gapReportId} disabled={loading} onChange={e=>{const id=e.target.value;setGapReportId(id);setTheme(reports.find(r=>r.id===id)?.themes[0]??"");setCurrent(null);setReason("");setError(null);}} className="w-full border rounded p-2 text-sm"><option value="">Select saved report</option>{reports.map(r=><option key={r.id} value={r.id}>{r.target_brand} · {new Date(r.created_at).toLocaleString()} · {r.id.slice(0,8)}</option>)}</select></div>
          <div className="w-40"><label className="block text-xs font-semibold uppercase text-slate-500">Theme</label><select value={theme} disabled={loading}
      onChange={e => {
        setTheme(e.target.value);
        setCurrent(null);
        setReason("");
        setError(null);
      }}
      className="w-full border rounded p-2 text-sm capitalize">
      <option value="">Select theme</option>{eligibleThemes.map(t => <option key={t} value={t}>{t}</option>)}
    </select></div>
          <button onClick={run} disabled={loading || !validReportId(gapReportId) || !eligibleThemes.includes(theme)} className="px-6 py-2 bg-teal-600 text-white rounded-lg disabled:opacity-50">{loading ? "Running..." : "Run Workflow"}</button>
        </section>

        <p className="text-sm text-slate-500">
          Save a report in the{" "}
          <Link href="/gaps" className="font-medium text-teal-700 underline">
            Gap Finder
          </Link>
          {" "}to select it here. Open Workflow History to inspect
          existing results without making a new AI request.
        </p>

        {reportError && <p role="alert" className="text-red-700 text-sm">{reportError}</p>}
        {loading && <section role="status" className="rounded-xl border bg-white p-5 space-y-3"><h3 className="font-bold">Live workflow progress</h3><p className="text-sm">Elapsed: {elapsed} seconds · {liveRun?.stage ?? "Preparing evidence / locating saved run"}</p><ul className="text-sm space-y-1">{[["Analyst",liveRun?.analyst_output],["Strategist",liveRun?.original_strategist_output],["First Critic",liveRun?.critic1_output],["Revision (if required)",liveRun?.revised_strategist_output],["Final Critic (if required)",liveRun?.critic2_output]].map(([label,output],i)=><li key={i}>{String(label)}: {output?"Saved":"Not yet saved"}</li>)}</ul><p className="text-xs text-slate-500">Database status updates every 3 seconds. Provider cooldowns and retries may occur; this page cannot see their exact timing.</p>{pollError&&<p className="text-amber-700 text-sm">{pollError}</p>}</section>}
        {error && <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg">{error}</div>}

        {current && (
          <div className="space-y-6">
            <div className="rounded-xl border bg-white p-4 text-sm">
              <p><strong>Viewing workflow:</strong> {current.id}</p>
              <p><strong>Source report:</strong> {current.gap_report_id}</p>
              <p><strong>Theme:</strong> {current.theme}</p>
              {current.resumable && current.status === "running" &&
                <p className="mt-2 text-amber-700">
                  Execution interrupted. Saved stages are preserved.
                  Select the same report and theme to resume.
                </p>}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="bg-white p-4 rounded-xl border"><p className="text-xs font-semibold uppercase text-slate-500">Stage</p><p className="text-xl font-bold">{["approved","rejected"].includes(effectiveDecision(current)) ? effectiveDecision(current) : current.stage}</p></div>
              <div className="bg-white p-4 rounded-xl border"><p className="text-xs font-semibold uppercase text-slate-500">Status</p><p className="text-xl font-bold">{displayStatus(current)}</p></div>
              <div className="bg-white p-4 rounded-xl border">
    <p className="text-xs font-semibold uppercase text-slate-500">Approval</p>
    {effectiveDecision(current) === 'blocked' ? (
      <p className="text-xl font-bold text-red-600">BLOCKED</p>
    ) : current.stage === 'awaiting_approval' && current.approval_status === "pending" ? (
      <p className="text-xl font-bold text-amber-600">AWAITING APPROVAL</p>
    ) : (
      <p className="text-xl font-bold">{effectiveDecision(current)}</p>
    )}
  </div>
            </div>

            {current.analyst_output && <section className="rounded-xl border bg-white p-5"><h3 className="font-bold mb-2">Analyst findings</h3><OutputFields value={current.analyst_output} /><details className="mt-4 text-xs text-slate-500"><summary className="cursor-pointer">View raw JSON</summary><pre className="mt-2 whitespace-pre-wrap break-words overflow-auto">{JSON.stringify(current.analyst_output, null, 2)}</pre></details></section>}
            {current.original_strategist_output && <section className="rounded-xl border bg-white p-5"><h3 className="font-bold mb-2">Original strategy — unapproved</h3>{current.original_strategist_output.actions?.map((action,i)=><details key={i} className="mb-3 rounded-lg border p-4"><summary className="cursor-pointer font-semibold">{String(action.action_type ?? "Action")} — {String(action.action_title ?? i+1)}</summary><div className="mt-3"><OutputFields value={action}/></div></details>)}<details className="mt-4 text-xs text-slate-500"><summary className="cursor-pointer">View raw JSON</summary><pre className="mt-2 whitespace-pre-wrap break-words overflow-auto">{JSON.stringify(current.original_strategist_output, null, 2)}</pre></details></section>}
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
                {current.revised_strategist_output.actions?.map((action,i)=><details key={i} className="mb-3 rounded-lg border p-4"><summary className="cursor-pointer font-semibold">{String(action.action_type ?? "Action")} — {String(action.action_title ?? i+1)}</summary><div className="mt-3"><OutputFields value={action}/></div></details>)}<details className="mt-4 text-xs text-slate-500"><summary className="cursor-pointer">View raw JSON</summary><pre className="mt-2 whitespace-pre-wrap break-words overflow-auto">{JSON.stringify(current.revised_strategist_output, null, 2)}</pre></details>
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
                <p className="text-sm">{String(current.critic2_output.executive_summary ?? "")}</p>{(current.critic2_output.issues ?? []).map((i,idx)=><p key={idx} className="mt-2 rounded bg-red-50 p-2 text-sm">{String(i.severity)}: {String(i.problematic_claim)} — {String(i.required_correction)}</p>)}
              </div>
            )}

            <div className="bg-white p-4 rounded-xl border">
              <h3 className="font-bold mb-2">Approval</h3>
              {canApprove ? (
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
                  <p><strong>Decision:</strong> {effectiveDecision(current)}</p>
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
              <tr key={r.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => {if (!loading) viewHistory(r);}}>
                <td className="p-3 font-mono text-xs"><button disabled={loading} onClick={e => {e.stopPropagation(); viewHistory(r);}} className="text-teal-700 underline">{r.id.slice(0, 8)} — View</button></td>
                <td className="p-3">{r.theme}</td>
                <td className="p-3">{["approved","rejected"].includes(effectiveDecision(r)) ? effectiveDecision(r) : r.stage}</td>
                <td className="p-3">{displayStatus(r)}</td>
                <td className="p-3">{effectiveDecision(r)}</td>
              </tr>
            ))}</tbody>
          </table>
        </section>
      </div>
    </main>
  );
}
