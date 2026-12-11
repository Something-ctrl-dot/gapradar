"use client";

import {useState} from "react";
import {
  calculateROI,
  example,
  type Inputs
} from "@/lib/roi/metrics";

const fields: [keyof Inputs,string][] = [
  ["baseline","Baseline monthly orders"],
  ["revenue","Net revenue per order (₹)"],
  ["variableCost","Variable cost per additional order (₹)"],
  ["marketing","Monthly marketing expenditure (₹)"],
  ["implementation","Other implementation expenditure (₹)"],
  ["pessimistic","Pessimistic order growth (%)"],
  ["base","Base order growth (%)"],
  ["optimistic","Optimistic order growth (%)"]
];

const initial = Object.fromEntries(
  fields.map(([k])=>[k,String(example[k])])
) as Record<keyof Inputs,string>;

const panel="rounded-xl border border-slate-200 bg-white p-5 shadow-sm";

const money=(n:number)=>
  new Intl.NumberFormat("en-IN",{
    style:"currency",
    currency:"INR",
    maximumFractionDigits:2
  }).format(n);

const num=(n:number)=>
  n.toLocaleString("en-IN",{maximumFractionDigits:2});

const pct=(n:number|null)=>
  n===null?"N/A":`${num(n)}%`;

export default function ROIPage(){
  const [raw,setRaw]=useState({...initial});

  const [initiative,setInitiative]=useState(
    "Sample Brand B — packaging improvement pilot"
  );

  const [rationale,setRationale]=useState(
    "Illustrative assumptions only. A one-month pilot tests whether improved packaging can generate 5%, 10% or 20% more orders. These inputs are not measured company figures."
  );

  let result:ReturnType<typeof calculateROI>|null=null;
  let inputs:Inputs|null=null;
  let error="";

  try{
    if(Object.values(raw).some(v=>!v.trim()))
      throw new Error("Complete every numeric input.");

    inputs=Object.fromEntries(
      fields.map(([k])=>[k,Number(raw[k])])
    ) as Inputs;

    result=calculateROI(inputs);

  }catch(e){
    error=e instanceof Error?e.message:"Invalid assumptions";
  }

  const exportReport=()=>{
    if(!result || !inputs || !rationale.trim() || !initiative.trim())return;

    const payload={
      initiative,
      period:"One month",
      currency:"INR",
      status:"Scenario assumptions, not a forecast",
      rationale,
      inputs,
      result,
      limitations:[
        "No causal attribution or validated demand forecast",
        "Constant net revenue and variable cost per additional order",
        "Baseline unit economics assumed unchanged",
        "No capacity, cannibalisation or repeat purchase effects",
        "Only non-negative incremental order growth modelled",
        "Incremental profit before tax"
      ]
    };

    const url=URL.createObjectURL(
      new Blob([JSON.stringify(payload,null,2)],
      {type:"application/json"})
    );

    const a=document.createElement("a");
    a.href=url;
    a.download="gapradar-roi-report.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="mx-auto max-w-6xl space-y-5 p-6 text-slate-900">
      <header>
        <h1 className="text-3xl font-semibold">
          Marketing ROI Calculator
        </h1>
        <p className="text-sm text-slate-600">
          Translate a marketing opportunity into an editable financial scenario.
        </p>
      </header>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        All inputs are planning assumptions unless independently verified.
        Results are scenario calculations, not predictions.
        No AI calls or database writes. Export before reloading.
      </div>

      <section className={panel}>
        <div className="flex flex-wrap justify-between gap-2">
          <h2 className="font-semibold">
            1. Define the marketing initiative
          </h2>
          <button
            className="rounded-lg border px-3 py-2 text-sm"
            onClick={()=>{
              setRaw({...initial});
              setInitiative("Sample Brand B — packaging improvement pilot");
              setRationale("Illustrative one-month scenario. Growth assumptions of 5%, 10% and 20% are not measured outcomes.");
            }}>
            Reset illustrative assumptions
          </button>
        </div>

        <label className="mt-4 block text-sm">
          Initiative / customer gap
          <input
            className="mt-1 w-full rounded-lg border p-2"
            value={initiative}
            maxLength={200}
            onChange={e=>setInitiative(e.target.value)}
          />
        </label>

        <label className="mt-4 block text-sm">
          Assumption rationale and evidence references
          <textarea
            className="mt-1 w-full rounded-lg border p-2"
            rows={3}
            maxLength={3000}
            value={rationale}
            onChange={e=>setRationale(e.target.value)}
          />
        </label>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {fields.map(([k,label])=>(
            <label key={k} className="text-sm">
              {label}
              <input
                type="number"
                min="0"
                step={k==="baseline"?"1":"any"}
                className="mt-1 w-full rounded-lg border p-2"
                value={raw[k]}
                onChange={e=>setRaw(x=>({
                  ...x,[k]:e.target.value
                }))}
              />
            </label>
          ))}
        </div>

        <p className="mt-4 text-xs text-slate-600">
          Net revenue excludes taxes and expected refunds.
          Variable cost includes relevant incremental fulfilment,
          product, packaging and payment costs.
          Do not count the same cost twice.
        </p>
      </section>

      {error&&(
        <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">
          {error}
        </p>
      )}

      {result&&<>
        <section className={panel}>
          <h2 className="font-semibold">2. Unit economics</h2>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Contribution per extra order",money(result.contribution)],
              ["Total initiative cost",money(result.spend)],
              ["Break-even additional orders",result.breakEven===null?"Not achievable":num(result.breakEven)],
              ["Break-even order growth",pct(result.breakEvenGrowth)]
            ].map(([label,value])=>(
              <div key={label} className="rounded-lg border p-4">
                <p className="text-xs text-slate-600">{label}</p>
                <p className="mt-2 text-xl font-semibold">{value}</p>
              </div>
            ))}
          </div>

          {result.contribution<=0&&(
            <p className="mt-3 rounded bg-red-50 p-3 text-sm text-red-800">
              Additional orders do not generate positive contribution.
              Growth alone cannot recover the initiative expenditure.
            </p>
          )}
        </section>

        <section className={panel}>
          <h2 className="font-semibold">3. Scenario comparison</h2>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  {["Metric","Pessimistic","Base","Optimistic"].map(t=>(
                    <th key={t} className="p-3">{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {([
                  ["Order growth",(s:ReturnType<typeof calculateROI>['scenarios'][number])=>pct(s.growth)],
                  ["Expected extra orders",s=>num(s.orders)],
                  ["Incremental revenue",s=>money(s.revenue)],
                  ["Incremental variable costs",s=>money(s.variableCost)],
                  ["Incremental contribution",s=>money(s.grossContribution)],
                  ["Incremental profit before tax",s=>money(s.profit)],
                  ["Initiative ROI",s=>pct(s.roi)],
                  ["Incremental revenue / marketing spend",s=>s.incrementalRevenueToMarketing===null?"N/A":`${num(s.incrementalRevenueToMarketing)}x`]
                ] as [string,(s:ReturnType<typeof calculateROI>['scenarios'][number])=>string][]).map(([label,format])=>(
                  <tr key={label} className="border-t">
                    <th className="p-3 font-medium">{label}</th>
                    {result.scenarios.map(s=>(
                      <td key={s.name}
                        className={`p-3 ${
                          label==="Initiative ROI"||
                          label==="Incremental profit before tax"
                            ?s.profit<0
                              ?"text-red-700"
                              :"text-teal-700"
                            :""
                        }`}>
                        {format(s)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-3 text-xs text-slate-600">
            Expected orders may be fractional because these are
            modelled expectations. Break-even orders are rounded upward.
            Revenue-to-marketing-spend is not verified ROAS.
          </p>
        </section>

        <section className={panel}>
          <h2 className="font-semibold">4. Decision guidance</h2>

          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {result.scenarios.map(s=>(
              <div key={s.name} className="rounded-lg border p-4">
                <h3 className="font-semibold capitalize">{s.name}</h3>

                <p className={`my-2 text-xl font-semibold ${
                  s.profit<0?"text-red-700":"text-teal-700"
                }`}>
                  {money(s.profit)}
                </p>

                <p className="text-sm">
                  {s.profit>0
                    ?"Positive incremental profit under these assumptions. Validate with a controlled pilot."
                    :s.profit===0
                      ?"Break-even under these assumptions. No incremental profit."
                      :"Loss-making under these assumptions. Reconsider costs or validate demand."}
                </p>
              </div>
            ))}
          </div>

          <button
            className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            disabled={!rationale.trim()||!initiative.trim()}
            onClick={exportReport}>
            Export ROI report JSON
          </button>
        </section>
      </>}

      <section className={panel}>
        <h2 className="font-semibold">
          Calculation methodology
        </h2>

        <div className="mt-3 space-y-2 text-sm">
          <p>Extra orders = Baseline orders × growth percentage</p>
          <p>Incremental revenue = Extra orders × net revenue per order</p>
          <p>Unit contribution = Net revenue − variable cost</p>
          <p>Incremental profit = Extra orders × unit contribution − total initiative expenditure</p>
          <p>Initiative ROI = Incremental profit ÷ total initiative expenditure × 100</p>
          <p>Break-even orders = Total initiative expenditure ÷ positive unit contribution, rounded up</p>
        </div>

        <p className="mt-4 text-xs text-slate-600">
          Simplified one-month incremental model. Baseline sales and
          economics are assumed unchanged. No demand decline,
          cannibalisation, capacity constraints, repeat purchases,
          discount changes or causal attribution modelled.
          Zero-spend ROI is undefined. Profit is before tax.
        </p>
      </section>
    </main>
  );
}
