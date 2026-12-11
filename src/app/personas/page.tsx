"use client";

import {useState} from "react";
import sample from "@/data/sample-reviews.json";

import {
  themes,parseReviews,findReviews,
  makePersona,normalise,
  type Theme
} from "@/lib/personas/metrics";

const source=(()=>{
  try{
    return {reviews:parseReviews(sample),error:""};
  }catch(e){
    return {
      reviews:[],
      error:e instanceof Error?e.message:"Invalid source dataset."
    };
  }
})();

const panel="rounded-xl border border-slate-200 bg-white p-5 shadow-sm";
const field="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm";
const primary="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
const secondary="rounded-lg border px-3 py-2 text-sm";

type Persona=ReturnType<typeof makePersona>;

export default function PersonasPage(){
  const [theme,setTheme]=useState<Theme>("freshness");
  const [query,setQuery]=useState("fresh");
  const [brand,setBrand]=useState("");
  const [selected,setSelected]=useState<string[]>([]);
  const [rationale,setRationale]=useState("");
  const [confirmed,setConfirmed]=useState(false);
  const [result,setResult]=useState<Persona|null>(null);
  const [error,setError]=useState("");

  const reviews=source.reviews;

  const brands=[...new Set(reviews.map(r=>r.brand))];

  const visible=findReviews(reviews,query,brand);

  const evidence=selected.flatMap(id=>
    reviews.filter(r=>r.id===id)
  );

  const invalidate=()=>{
    setResult(null);
    setConfirmed(false);
    setError("");
  };

  const toggle=(id:string)=>{
    invalidate();

    if(selected.includes(id)){
      setSelected(ids=>ids.filter(x=>x!==id));
      return;
    }

    if(selected.length>=6){
      setError("Select a maximum of six reviews.");
      return;
    }

    const candidate=reviews.find(r=>r.id===id);

    if(!candidate)return;

    if(evidence.some(r=>
      normalise(r.text)===normalise(candidate.text)
    )){
      setError("This review duplicates already-selected evidence.");
      return;
    }

    setSelected(ids=>[...ids,id]);
  };

  const generate=()=>{
    try{
      setResult(makePersona(
        reviews,selected,theme,rationale,confirmed
      ));
      setError("");
    }catch(e){
      setResult(null);
      setError(e instanceof Error?e.message:"Unable to generate persona.");
    }
  };

  const exportReport=()=>{
    if(!result)return;

    const url=URL.createObjectURL(new Blob(
      [JSON.stringify(result,null,2)],
      {type:"application/json"}
    ));

    const a=document.createElement("a");
    a.href=url;
    a.download="gapradar-persona-report.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return(
    <main className="mx-auto max-w-6xl space-y-5 p-6 text-slate-900">
      <header>
        <h1 className="text-3xl font-semibold">
          Customer Persona Generator
        </h1>
        <p className="text-sm text-slate-600">
          Develop evidence-linked behavioural hypotheses.
        </p>
      </header>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        SIMULATED PERSONAS ONLY. All source reviews are synthetic.
        This rule-based tool does not identify real customers,
        infer demographics or estimate market segment sizes.
        No AI calls or database writes. Export before leaving.
      </div>

      {source.error&&(
        <p role="alert" className="rounded bg-red-50 p-4 text-red-800">
          {source.error}
        </p>
      )}

      {!source.error&&<>
        <section className={panel}>
          <h2 className="font-semibold">1. Choose a customer need</h2>

          <label className="mt-3 block text-sm">
            Behavioural theme
            <select className={field} value={theme}
              onChange={e=>{
                const next=e.target.value as Theme;
                setTheme(next);
                setQuery(themes[next].search);
                setSelected([]);
                setRationale("");
                invalidate();
              }}>
              {(Object.keys(themes) as Theme[]).map(t=>(
                <option key={t} value={t}>{themes[t].name}</option>
              ))}
            </select>
          </label>

          <p className="mt-3 text-sm text-slate-600">
            Potential motivation: {themes[theme].motivation}
            {" "}This is a proposed hypothesis, not a verified trait.
          </p>
        </section>

        <section className={panel}>
          <h2 className="font-semibold">2. Find supporting evidence</h2>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-sm">Search review text or ID
              <input className={field}
                value={query}
                onChange={e=>setQuery(e.target.value)}
                placeholder="freshness, price, protein..."/>
            </label>

            <label className="text-sm">Brand
              <select className={field} value={brand}
                onChange={e=>setBrand(e.target.value)}>
                <option value="">All brands</option>
                {brands.map(b=><option key={b}>{b}</option>)}
              </select>
            </label>
          </div>

          <p className="my-3 text-sm text-slate-600">
            {reviews.length} synthetic source records.
            {" "}{visible.length} matches.
            {" "}{selected.length}/6 selected.
            Select at least two distinct relevant reviews.
          </p>

          <div className="max-h-[480px] space-y-2 overflow-y-auto">
            {visible.slice(0,40).map(r=>(
              <label key={r.id}
                className="flex cursor-pointer gap-3 rounded-lg border p-3">
                <input type="checkbox"
                  checked={selected.includes(r.id)}
                  onChange={()=>toggle(r.id)}/>

                <div className="min-w-0">
                  <p className="text-xs font-semibold text-teal-800">
                    {r.id} · {r.brand}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm">
                    {r.text}
                  </p>
                </div>
              </label>
            ))}

            {!visible.length&&(
              <p className="p-4 text-sm text-slate-600">
                No matching reviews. Try another search term.
              </p>
            )}
          </div>

          {visible.length>40&&(
            <p className="mt-2 text-xs text-slate-600">
              Showing the first 40 matches.
              Refine your search to find other records.
            </p>
          )}
        </section>

        <section className={panel}>
          <div className="flex justify-between gap-2">
            <h2 className="font-semibold">3. Review selected evidence</h2>

            <button className={secondary}
              onClick={()=>{
                setSelected([]);
                invalidate();
              }}>Clear selection</button>
          </div>

          <div className="mt-3 space-y-2">
            {evidence.map(r=>(
              <article key={r.id} className="rounded-lg border p-3">
                <div className="flex justify-between gap-2">
                  <p className="text-xs font-semibold text-teal-800">
                    {r.id} · {r.brand}
                  </p>

                  <button className="text-xs text-red-700"
                    onClick={()=>toggle(r.id)}>Remove</button>
                </div>

                <p className="mt-2 text-sm">{r.text}</p>
              </article>
            ))}

            {!evidence.length&&(
              <p className="text-sm text-slate-600">
                No supporting reviews selected.
              </p>
            )}
          </div>

          <label className="mt-4 block text-sm">
            Explain how these reviews support the proposed persona
            <textarea className={field}
              rows={3} maxLength={2000}
              value={rationale}
              onChange={e=>{
                setRationale(e.target.value);
                invalidate();
              }}/>
          </label>

          <label className="mt-4 flex items-start gap-2 text-sm">
            <input type="checkbox" checked={confirmed}
              onChange={e=>{
                setConfirmed(e.target.checked);
                setResult(null);
                setError("");
              }}/>
            I have read the selected reviews and confirm that
            they support the proposed theme. I understand that
            this persona is simulated.
          </label>

          <button className={`${primary} mt-4`}
            disabled={selected.length<2||
              !confirmed||!rationale.trim()}
            onClick={generate}>
            Generate simulated persona
          </button>

          {error&&(
            <p role="alert" className="mt-3 rounded bg-red-50 p-3 text-sm text-red-800">
              {error}
            </p>
          )}
        </section>

        {result&&(
          <section className={panel}>
            <p className="text-xs font-semibold text-amber-800">
              SIMULATED PERSONA — RESEARCH HYPOTHESIS
            </p>

            <h2 className="mt-2 text-2xl font-semibold">
              {result.persona}
            </h2>

            <p className="mt-2 text-sm text-slate-600">
              Supported by {result.evidenceCount} selected synthetic
              review records. This count is not segment prevalence.
            </p>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {[
                ["Potential motivation",result.hypotheses.potentialMotivation],
                ["Product opportunity",result.hypotheses.productOpportunity],
                ["Messaging opportunity",result.hypotheses.messagingOpportunity],
                ["Validation plan",result.hypotheses.validationPlan]
              ].map(([label,text])=>(
                <article key={label} className="rounded-lg border p-4">
                  <h3 className="font-semibold">{label}</h3>
                  <p className="mt-2 text-sm">{text}</p>
                </article>
              ))}
            </div>

            <h3 className="mt-4 font-semibold">Research rationale</h3>
            <p className="mt-2 text-sm">{result.rationale}</p>

            <h3 className="mt-4 font-semibold">Supporting reviews</h3>

            <div className="mt-2 space-y-2">
              {result.evidence.map(r=>(
                <article key={r.id} className="rounded-lg bg-slate-50 p-3">
                  <p className="text-xs font-semibold">
                    {r.id} · {r.brand}
                  </p>
                  <p className="mt-1 text-sm">{r.text}</p>
                </article>
              ))}
            </div>

            <h3 className="mt-4 font-semibold">Limitations</h3>

            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
              {result.limitations.map(l=><li key={l}>{l}</li>)}
            </ul>

            <button className={`${primary} mt-4`}
              onClick={exportReport}>
              Export persona report JSON
            </button>
          </section>
        )}
      </>}
    </main>
  );
}
