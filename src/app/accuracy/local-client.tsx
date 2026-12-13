"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {confusion,fields,type Field,type evaluate,type EvaluationPolicy} from "@/lib/accuracy/metrics";

type Run = {id:string;provider:string;model:string;status:string;total_reviews:number;completed_reviews:number;created_at:string};
type ResponseData = {progress:{labelled:number;total:number};runs:Run[];run?:Run;evaluation:ReturnType<typeof evaluate>|null;strictEvaluation?:ReturnType<typeof evaluate>|null};
const names = {sentiment:"Sentiment",type:"Feedback type",theme:"Theme",severity:"Severity (human unmet needs)",exact:"All four fields"};
const pct = (x:number|null) => x===null?"N/A":`${x.toFixed(1)}%`;
const panel = "rounded-xl border border-slate-200 bg-white p-5 shadow-sm";
export default function AccuracyPage(){
  const [data,setData]=useState<ResponseData|null>(null);
  const [runId,setRunId]=useState("");
  const [retry,setRetry]=useState(0);
  const [field,setField]=useState<Field>("theme");
  const [policy,setPolicy]=useState<EvaluationPolicy>("schema");
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    let cancelled=false;
    const query=runId?`?runId=${encodeURIComponent(runId)}`:"";
    fetch(`/api/accuracy${query}`,{cache:"no-store"}).then(async res=>{
      const body=await res.json();
      if(!res.ok)throw new Error(body.error||"Evaluation failed");
      if(!cancelled)setData(body);
    }).catch(e=>{if(!cancelled)setError(e instanceof Error?e.message:"Request failed");}).finally(()=>{if(!cancelled)setLoading(false);});
    return()=>{cancelled=true;};
  },[runId,retry]);
  const result=policy==="evidence"?data?.strictEvaluation:data?.evaluation;
  const matrix=result?confusion(result.rows,field):null;
  const reload=()=>{setLoading(true);setError("");setRetry(v=>v+1);};
  const exportReport=()=>{
    if(!result||!data?.run)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify({dataset:"Synthetic sample; human-v2 cohort",run:data.run,evaluation:result,schemaEvaluation:data.evaluation,strictEvaluation:data.strictEvaluation,limitations:["Single human evaluator; prior exposure possible","Exact-text distinct; translations may overlap","Schema validity is not semantic accuracy","Historical source version not independently attested","Model groups are unequal and non-random; attribution is recorded, not independently attested","Unknown attribution includes missing and duplicate prediction rows","Macro F1 uses human-supported classes only"]},null,2)],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download=`gapradar-accuracy-${data.run.id}.json`;a.click();URL.revokeObjectURL(url);
  };
  return <main className="mx-auto max-w-6xl space-y-5 p-6 text-slate-900">
    <header><h1 className="text-3xl font-semibold">AI Accuracy Scorecard</h1><p className="text-sm text-slate-600">Compare saved AI classifications with independently submitted human labels.</p></header>
    <div className={panel}><p className="font-semibold">Evaluation cohort</p><p className="mt-2 text-2xl font-semibold">{data?`${data.progress.labelled} / ${data.progress.total}`:"—"}</p><p className="text-sm text-slate-600">Human labels saved. Results remain hidden until the entire cohort is labelled.</p><div className="mt-3 flex flex-wrap gap-3"><Link href="/labelling" className="rounded-lg bg-teal-700 px-4 py-2 text-white">Open Manual Labels</Link><button onClick={reload} disabled={loading} className="rounded-lg border px-4 py-2 disabled:opacity-50">Refresh</button></div></div>
    {loading&&<p role="status">Loading evaluation data…</p>}
    {error&&<p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{error}</p>}
    {!loading&&!error&&data&&data.progress.labelled<data.progress.total&&<p className="rounded-lg border border-amber-200 bg-amber-50 p-4">Complete the remaining {data.progress.total-data.progress.labelled} human labels. No accuracy scores have been calculated.</p>}
    {!loading&&!error&&data&&data.progress.labelled===data.progress.total&&<>
      <div className={panel}><label className="block font-semibold" htmlFor="run">Saved analysis run</label><select id="run" value={data.run?.id??""} onChange={e=>{setError("");setLoading(true);setRunId(e.target.value);}} className="mt-2 w-full rounded border p-2"><option value="" disabled>Select a run</option>{data.runs.map(r=><option key={r.id} value={r.id}>{r.created_at} · {r.provider} · {r.completed_reviews}/{r.total_reviews} · {r.id.slice(0,8)}</option>)}</select><p className="mt-2 text-sm text-slate-600">Provider is run metadata; individual predictions may use fallback models.</p></div>
      {data.evaluation&&<div className={panel}>
        <label htmlFor="policy" className="font-semibold">Evaluation policy</label>
        <select id="policy" value={policy} onChange={e=>setPolicy(e.target.value as EvaluationPolicy)} className="ml-3 rounded border p-2">
          <option value="schema">Schema-based (original)</option><option value="evidence">Schema + evidence excerpt</option>
        </select>
        <p className="mt-2 text-sm text-slate-600">Both policies use the same human labels and historical predictions. The stricter policy also rejects quotes that fail the live excerpt validator. Evidence acceptance is not semantic correctness.</p>
      </div>}
      {!result&&<p>No saved analysis available.</p>}
      {result&&matrix&&<>
        <div className={panel}><h2 className="font-semibold">Prediction coverage</h2><p>{result.overall.valid} accepted under selected policy · {result.overall.invalid} schema-invalid · {result.overall.invalidEvidence} evidence-rejected · {result.overall.missing} missing · {result.overall.duplicate} duplicate-ID predictions (review groups)</p><p className="text-sm text-slate-600">Invalid, evidence-rejected, missing and duplicate predictions count as errors. Valid-only accuracy is shown separately. Severity is assessed only for human-labelled complaints/wishes.</p></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{([...fields,"exact"] as const).map(f=>{const m=result.overall[f];return <div key={f} className={panel}><h2 className="text-sm font-semibold">{names[f]}</h2><p className="my-2 text-3xl font-semibold text-teal-700">{pct(m.accuracy)}</p><p className="text-sm">{m.correct}/{m.total} correct · {m.valid} valid</p><p className="text-xs text-slate-600">Valid-only: {pct(m.validOnlyAccuracy)}</p>{f!=="exact"&&<p className="text-xs text-slate-600">Macro F1: {pct(result.overall.macroF1[f])}</p>}</div>;})}</div>
        <div className={panel}><h2 className="mb-3 font-semibold">Performance by language (end-to-end)</h2><div className="overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th>Language / N</th>{([...fields,"exact"] as const).map(f=><th className="p-2" key={f}>{names[f]}</th>)}</tr></thead><tbody>{result.languages.map(l=><tr className="border-t" key={l.language}><td className="p-2">{({en:"English",hi:"Hindi",hinglish:"Hinglish"} as Record<string,string>)[l.language]??l.language} ({l.total})</td>{([...fields,"exact"] as const).map(f=><td className="p-2" key={f}>{pct(l[f].accuracy)} ({l[f].correct}/{l[f].total})</td>)}</tr>)}</tbody></table></div></div>
        <div className={panel}>
          <h2 className="mb-2 font-semibold">Performance by recorded provider and model</h2>
          <p className="mb-3 text-sm text-slate-600">Each cell shows end-to-end accuracy (correct / eligible) and valid-only accuracy. Missing or duplicate predictions remain in an unknown-attribution group. Models received different reviews and sample sizes; this is not a controlled comparison.</p>
          <div className="overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Recorded model / N</th>{([...fields,"exact"] as const).map(f=><th className="p-2" key={f}>{names[f]}</th>)}</tr></thead><tbody>
            {result.models.map(m=><tr className="border-t align-top" key={m.key}>
              <td className="p-2"><strong>{m.attribution?`${m.attribution.provider} / ${m.attribution.model}`:"Unknown or ambiguous"}</strong><p>n={m.total} · {m.valid} accepted</p><p className="text-xs text-slate-600">{m.invalid} schema-invalid · {m.invalidEvidence} evidence-rejected · {m.missing} missing · {m.duplicate} duplicate</p></td>
              {([...fields,"exact"] as const).map(f=><td className="p-2" key={f}>{pct(m[f].accuracy)} ({m[f].correct}/{m[f].total})<p className="text-xs text-slate-600">Valid-only: {pct(m[f].validOnlyAccuracy)} ({m[f].correct}/{m[f].valid})</p></td>)}
            </tr>)}
          </tbody></table></div>
        </div>
        <p className="text-xs text-slate-600">Macro F1 averages F1 across classes present in the human reference labels; unavailable predictions count as false negatives. Severity excludes human praise/questions. Exact match includes all four fields.</p>
        <div className={panel}><h2 className="font-semibold">Confusion matrix</h2><label className="text-sm">Classification field <select value={field} onChange={e=>setField(e.target.value as Field)} className="m-2 rounded border p-2">{fields.map(f=><option key={f} value={f}>{names[f]}</option>)}</select></label><p className="mb-3 text-xs text-slate-600">Rows = human label; columns = AI prediction. Bracketed columns indicate unusable predictions.</p><div className="overflow-auto"><table className="w-full text-sm"><thead><tr><th className="p-2 text-left">Human / AI</th>{matrix.predicted.map(p=><th key={p} className="p-2">{p}</th>)}</tr></thead><tbody>{matrix.actual.map((a,i)=><tr className="border-t" key={a}><th className="p-2 text-left">{a}</th>{matrix.predicted.map((p,j)=><td key={p} className={`p-2 text-center ${a===p?"bg-teal-50":""}`}>{matrix.counts[i][j]}</td>)}</tr>)}</tbody></table></div></div>
        <div className={panel}><div className="flex flex-wrap justify-between gap-2"><h2 className="font-semibold">Error analysis</h2><button onClick={exportReport} className="rounded bg-slate-900 px-3 py-2 text-sm text-white">Export JSON</button></div><p className="my-2 text-sm text-slate-600">Rows with at least one mismatched or unavailable prediction.</p><div className="max-h-[32rem] overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th>ID / review / recorded model</th><th>Human</th><th>AI</th></tr></thead><tbody>{result.rows.filter(r=>!r.predicted||fields.some(f=>r.human[f]!==r.predicted?.[f])).map(r=><tr key={r.review_id} className="border-t align-top"><td className="p-2"><strong>{r.review_id}</strong><p>{r.review_text}</p><p className="text-xs text-slate-600">{r.attribution?`${r.attribution.provider} / ${r.attribution.model}`:"Unknown or ambiguous attribution"}</p></td><td className="p-2">{fields.map(f=><p key={f}>{f}: {r.human[f]??"N/A"}</p>)}</td><td className="p-2">{r.predicted?fields.map(f=><p key={f} className={r.human[f]!==r.predicted?.[f]?"text-red-700":""}>{f}: {r.predicted?.[f]??"N/A"}</p>):r.status}</td></tr>)}</tbody></table></div></div>
      </>}
    </>}
    <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm">Synthetic, single-evaluator benchmark, not real-world accuracy. Prior exposure to predictions and displayed star ratings is possible. Distinct normalized texts can still be translations of one another. Historical runs lack independently verified source-version snapshots. Do not tune the classifier on these labels and then claim an independent test result on the same cohort.</p>
  </main>;
}
