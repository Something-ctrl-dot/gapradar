"use client";

import {useState} from "react";
import {
  categories,emptyDraft,saveSignal,
  summarise,filterSignals,
  type Category,type Draft,type Signal
} from "@/lib/scout/metrics";

const panel="rounded-xl border border-slate-200 bg-white p-5 shadow-sm";
const field="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm";
const primary="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
const secondary="rounded-lg border px-3 py-2 text-sm";

const fields:[
  "observation"|"need"|"hypothesis"|"limitation"|"validation",
  string
][]=[
  ["observation","Exact observation"],
  ["need","Potential customer need"],
  ["hypothesis","Marketing hypothesis"],
  ["limitation","Evidence limitations and bias"],
  ["validation","Proposed validation plan"]
];

export default function ScoutPage(){
  const [signals,setSignals]=useState<Signal[]>([]);
  const [draft,setDraft]=useState<Draft>({...emptyDraft});
  const [editing,setEditing]=useState<string|null>(null);
  const [category,setCategory]=useState<Category|"all">("all");
  const [search,setSearch]=useState("");
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  const stats=summarise(signals);
  const visible=filterSignals(signals,category,search);

  const update=(patch:Partial<Draft>)=>{
    setDraft(d=>({...d,...patch}));
    setError("");
    setNotice("");
  };

  const clear=()=>{
    setDraft({...emptyDraft});
    setEditing(null);
    setError("");
    setNotice("");
  };

  const save=()=>{
    try{
      setSignals(saveSignal(
        signals,draft,editing??crypto.randomUUID()
      ));
      clear();
      setNotice("Observation saved.");
    }catch(e){
      setError(e instanceof Error?e.message:"Invalid observation.");
    }
  };

  const loadExample=()=>{
    if(editing || JSON.stringify(draft)!==JSON.stringify(emptyDraft)){
      if(!window.confirm("Replace the current form?"))return;
    }

    clear();

    setDraft({
      category:"Public social discussions",
      provenance:"synthetic",
      source:"Synthetic training example",
      url:"",
      date:new Date().toISOString().slice(0,10),
      observation:"Illustrative discussion about snacks losing crunch after opening.",
      need:"Packaging that preserves freshness.",
      hypothesis:"Resealable packaging may improve perceived convenience.",
      limitation:"Fictional example, not observed public demand.",
      validation:"Interview customers and run a controlled packaging comparison."
    });
  };

  const exportReport=()=>{
    const report={
      method:"Manual observation register",
      exportedAt:new Date().toISOString(),
      limitations:[
        "Public sources are user supplied and not independently verified.",
        "Synthetic observations are fictional.",
        "Observation counts are not market demand estimates.",
        "Hypotheses require independent validation."
      ],
      summary:stats,
      signals
    };

    const url=URL.createObjectURL(new Blob(
      [JSON.stringify(report,null,2)],
      {type:"application/json"}
    ));

    const a=document.createElement("a");
    a.href=url;
    a.download="gapradar-scout-report.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return(
    <main className="mx-auto max-w-6xl space-y-5 p-6 text-slate-900">
      <header>
        <h1 className="text-3xl font-semibold">Alternative Data Scout</h1>
        <p className="text-sm text-slate-600">
          Turn external observations into testable marketing hypotheses.
        </p>
      </header>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        Use only public or synthetic non-sensitive information.
        No scraping, AI calls or independent source verification.
        Browser memory only. Export before navigating away.
      </div>

      <section className={panel}>
        <div className="flex flex-wrap justify-between gap-2">
          <h2 className="font-semibold">
            1. {editing?"Edit observation":"Register an observation"}
          </h2>
          <button className={secondary} onClick={loadExample}>
            Load synthetic example
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-sm">Source category
            <select className={field} value={draft.category}
              onChange={e=>update({category:e.target.value as Category})}>
              {categories.map(c=><option key={c}>{c}</option>)}
            </select>
          </label>

          <label className="text-sm">Evidence provenance
            <select className={field} value={draft.provenance}
              onChange={e=>update({
                provenance:e.target.value as Draft["provenance"],url:""
              })}>
              <option value="public">Public source — unverified</option>
              <option value="synthetic">Synthetic — fictional</option>
            </select>
          </label>

          <label className="text-sm">Source name
            <input className={field} value={draft.source}
              maxLength={2000}
              onChange={e=>update({source:e.target.value})}/>
          </label>

          <label className="text-sm">Observation date
            <input className={field} type="date" value={draft.date}
              onChange={e=>update({date:e.target.value})}/>
          </label>

          {draft.provenance==="public"&&(
            <label className="text-sm sm:col-span-2">
              Public source URL (required)
              <input className={field} type="url" value={draft.url}
                maxLength={2000}
                onChange={e=>update({url:e.target.value})}/>
            </label>
          )}

          {fields.map(([k,label])=>(
            <label key={k} className="text-sm sm:col-span-2">
              {label}
              <textarea className={field} rows={2}
                value={draft[k]} maxLength={2000}
                onChange={e=>update({[k]:e.target.value})}/>
            </label>
          ))}
        </div>

        <div className="mt-4 flex gap-2">
          <button className={primary} onClick={save}>
            {editing?"Update observation":"Save observation"}
          </button>
          <button className={secondary} onClick={clear}>
            Clear form
          </button>
        </div>

        {error&&<p role="alert" className="mt-3 rounded bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {notice&&<p role="status" className="mt-3 text-sm text-teal-800">{notice}</p>}
      </section>

      <section className={panel}>
        <h2 className="font-semibold">2. Research coverage</h2>

        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {[
            ["Total observations",stats.total],
            ["Public — unverified",stats.public],
            ["Synthetic examples",stats.synthetic]
          ].map(([label,value])=>(
            <div key={label} className="rounded-lg border p-4">
              <p className="text-xs text-slate-600">{label}</p>
              <p className="mt-2 text-2xl font-semibold">{value}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 space-y-2">
          {stats.categories.map(c=>(
            <div key={c.category} className="flex justify-between border-b pb-2 text-sm">
              <span>{c.category}</span>
              <span>{c.count}</span>
            </div>
          ))}
        </div>

        <p className="mt-3 text-xs text-slate-600">
          Counts describe research coverage, not market size or verified demand.
        </p>
      </section>

      <section className={panel}>
        <div className="flex flex-wrap justify-between gap-2">
          <h2 className="font-semibold">3. Evidence register</h2>
          <button className={primary} disabled={!signals.length}
            onClick={exportReport}>Export all observations JSON</button>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <input className={field} value={search}
            placeholder="Search observations..."
            aria-label="Search observations"
            onChange={e=>setSearch(e.target.value)}/>

          <select className={field} value={category}
            aria-label="Filter by category"
            onChange={e=>setCategory(e.target.value as Category|"all")}>
            <option value="all">All categories</option>
            {categories.map(c=><option key={c}>{c}</option>)}
          </select>
        </div>

        <p className="my-3 text-xs text-slate-600">
          Showing {visible.length} of {signals.length} observations
        </p>

        {!visible.length&&(
          <p className="rounded-lg border border-dashed p-5 text-sm text-slate-600">
            No matching observations. Register a source or load an example.
          </p>
        )}

        <div className="space-y-3">
          {visible.map(s=>(
            <article key={s.id} className="rounded-lg border p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <p className="font-semibold">{s.source}</p>
                  <p className="text-xs text-slate-600">
                    {s.category} · {s.date}
                  </p>
                  <p className="mt-1 text-xs text-amber-800">
                    {s.provenance==="synthetic"?
                      "Synthetic — fictional":
                      "Public source — unverified"}
                  </p>
                </div>

                <div className="flex gap-3 text-sm">
                  <button className="text-teal-800" onClick={()=>{
                    setDraft({...s});
                    setEditing(s.id);
                    setError("");
                    setNotice("");
                    window.scrollTo({top:0,behavior:"smooth"});
                  }}>Edit</button>

                  <button className="text-red-700" onClick={()=>{
                    if(!window.confirm("Delete this observation?"))return;
                    setSignals(rows=>rows.filter(r=>r.id!==s.id));
                    if(editing===s.id)clear();
                  }}>Delete</button>
                </div>
              </div>

              {s.url&&<p className="mt-2 break-all text-xs text-slate-600">{s.url}</p>}

              <dl className="mt-3 grid gap-3 sm:grid-cols-2 text-sm">
                {fields.map(([k,label])=>(
                  <div key={k}>
                    <dt className="font-medium">{label}</dt>
                    <dd className="mt-1 whitespace-pre-wrap text-slate-700">{s[k]}</dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
