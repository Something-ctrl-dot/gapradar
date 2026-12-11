"use client";

import {useState} from "react";
import {
  LineChart,Line,XAxis,YAxis,
  CartesianGrid,Tooltip,Legend,ResponsiveContainer
} from "recharts";

import {
  parseTrends,filterDates,analyseTrends,
  syntheticCSV,type Dataset
} from "@/lib/trends/metrics";

const panel="rounded-xl border border-slate-200 bg-white p-5 shadow-sm";
const field="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm";

const colors=[
  "#0f766e","#2563eb","#d97706","#9333ea",
  "#dc2626","#475569","#0891b2","#65a30d"
];

const fmt=(n:number|null)=>
  n===null?"N/A":n.toLocaleString("en-IN",{
    maximumFractionDigits:2
  });

export default function TrendsPage(){
  const [data,setData]=useState<Dataset|null>(null);
  const [filename,setFilename]=useState("");
  const [provenance,setProvenance]=useState<
    "synthetic"|"user-uploaded"
  >("synthetic");

  const [start,setStart]=useState("");
  const [end,setEnd]=useState("");
  const [context,setContext]=useState("");
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);

  const load=(
    text:string,name:string,origin:"synthetic"|"user-uploaded"
  )=>{
    try{
      const parsed=parseTrends(text);
      setData(parsed);
      setFilename(name);
      setProvenance(origin);
      setStart(parsed.rows[0].date);
      setEnd(parsed.rows[parsed.rows.length-1].date);
      setContext(origin==="synthetic"
        ?"Fictional monthly example. Not Google Trends data."
        :"");
      setError("");
    }catch(e){
      setData(null);
      setFilename("");
      setContext("");
      setError(e instanceof Error?e.message:"Invalid CSV.");
    }
  };

  const rows=data?filterDates(data,start,end):[];
  const stats=data?analyseTrends(data,rows):[];

  const chartData=rows.map(r=>({
    date:r.date,
    time:Date.parse(r.date+"T00:00:00Z"),
    ...Object.fromEntries(r.values.map(
      (v,i)=>["series"+i,typeof v==="number"?v:null]
    ))
  }));

  const exportReport=()=>{
    if(!data||!rows.length||!context.trim())return;

    const report={
      source:provenance==="synthetic"
        ?"Synthetic demonstration"
        :"User-supplied CSV, not independently authenticated",
      attribution:provenance==="synthetic"
        ?null:"Google Trends (https://trends.google.com/), as identified by the uploader",
      filename,
      context,
      interval:data.interval,
      metadata:data.metadata,
      terms:data.terms,
      dateRange:{start,end},
      rows,
      stats,
      methodology:[
        "Index points on the original 0–100 scale; no renormalisation.",
        "Averages use numeric observations only; missing and <1 are excluded and counted separately.",
        "First and last equal-sized windows, excluding the middle row when odd.",
        "Direction requires at least two fully numeric observations in each window.",
        "Rising >= 1 index point; declining <= -1; otherwise stable. Threshold is a heuristic.",
        "Not the official Google Trends Rising queries metric.",
        "Search interest is not absolute search volume, sales or market demand."
      ]
    };

    const url=URL.createObjectURL(new Blob(
      [JSON.stringify(report,null,2)],
      {type:"application/json"}
    ));

    const a=document.createElement("a");
    a.href=url;
    a.download="gapradar-trends-report.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return(
    <main className="mx-auto max-w-6xl space-y-5 p-6 text-slate-900">
      <header>
        <h1 className="text-3xl font-semibold">
          Google Trends Analyser
        </h1>
        <p className="text-sm text-slate-600">
          Compare relative search interest and investigate demand hypotheses.
        </p>
      </header>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        Search interest is not absolute search volume or sales.
        Compare terms exported together under the same settings.
        Uploaded sources are not authenticated.
        Data stays in browser memory; export before leaving.
      </div>

      <section className={panel}>
        <h2 className="font-semibold">1. Import search-interest data</h2>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input
            type="file"
            accept=".csv,text/csv"
            aria-label="Upload interest over time CSV"
            disabled={loading}
            className="max-w-full text-sm"
            onChange={async e=>{
              const file=e.target.files?.[0];
              e.target.value="";
              if(!file)return;
              setLoading(true);
              try{
                if(file.size>2_000_000)
                  throw new Error("Maximum CSV size is 2 MB.");

                load(await file.text(),file.name,"user-uploaded");
              }catch(err){
                setData(null);
                setFilename("");
                setError(err instanceof Error?err.message:"Unable to read file.");
              }finally{
                setLoading(false);
              }
            }}
          />

          <button
            className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50"
            disabled={loading}
            onClick={()=>load(
              syntheticCSV,"synthetic-example.csv","synthetic"
            )}>
            Load synthetic example
          </button>

          <a href="https://trends.google.com/trends/explore"
            target="_blank" rel="noopener noreferrer"
            className="text-sm text-teal-800 underline">
            Open Google Trends
          </a>
        </div>

        <p className="mt-3 text-xs text-slate-600">
          Supports English Interest over time exports with daily,
          weekly or monthly dates. Hourly data, related queries,
          regional tables and nonstandard layouts are not supported.
        </p>

        {loading&&<p className="mt-2 text-sm">Reading CSV...</p>}

        {error&&<p role="alert" className="mt-3 rounded bg-red-50 p-3 text-sm text-red-800">{error}</p>}

        {data&&<>
          <p role="status" className="mt-4 text-sm text-teal-800">
            Loaded {filename}: {data.rows.length} periods,
            {" "}{data.terms.length} keyword columns.
          </p>

          <p className="mt-1 text-sm text-amber-800">
            {provenance==="synthetic"
              ?"Synthetic example — fictional data"
              :"User-uploaded data — source not independently verified"}
          </p>

          {!!data.metadata.length&&(
            <pre className="mt-2 whitespace-pre-wrap break-all rounded bg-slate-50 p-3 text-xs">
              {data.metadata.join("\n")}
            </pre>
          )}

          <label className="mt-4 block text-sm">
            Research context — region, category, search type,
            date range and source link
            <textarea
              className={field}
              rows={3}
              maxLength={3000}
              value={context}
              onChange={e=>setContext(e.target.value)}
              placeholder="Record the original Google Trends settings and source URL."
            />
          </label>
        </>}
      </section>

      {data&&<>
        <section className={panel}>
          <h2 className="font-semibold">2. Filter research period</h2>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-sm">Start date
              <input className={field} type="date"
                value={start}
                onChange={e=>setStart(e.target.value)}/>
            </label>

            <label className="text-sm">End date
              <input className={field} type="date"
                value={end}
                onChange={e=>setEnd(e.target.value)}/>
            </label>
          </div>

          <button className="mt-3 rounded-lg border px-3 py-2 text-sm"
            onClick={()=>{
              setStart(data.rows[0].date);
              setEnd(data.rows[data.rows.length-1].date);
            }}>Reset date range</button>

          <p className="mt-3 text-sm text-slate-600">
            Showing {rows.length} of {data.rows.length} periods.
            Original index scale retained.
          </p>

          {!rows.length&&(
            <p role="alert" className="mt-2 text-sm text-red-800">
              No observations in this date range.
            </p>
          )}
        </section>

        {!!rows.length&&<>
          <section className={panel}>
            <h2 className="font-semibold">3. Search-interest comparison</h2>

            <div className="mt-4 h-[360px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3"/>
                  <XAxis
                    dataKey="time"
                    type="number"
                    scale="time"
                    domain={["dataMin","dataMax"]}
                    tickFormatter={v=>new Date(Number(v)).toISOString().slice(0,10)}
                    tick={{fontSize:11}}
                    minTickGap={30}
                  />
                  <YAxis domain={[0,100]} tick={{fontSize:11}}/>
                  <Tooltip labelFormatter={v=>
                    new Date(Number(v)).toISOString().slice(0,10)
                  }/>
                  <Legend/>
                  {data.terms.map((term,i)=>(
                    <Line key={term}
                      dataKey={"series"+i}
                      name={term}
                      stroke={colors[i]}
                      strokeWidth={2}
                      dot={rows.length<=30}
                      connectNulls={false}
                      isAnimationActive={false}/>
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>

            <p className="mt-3 text-xs text-slate-600">
              Missing and &lt;1 observations are gaps in the chart.
              Monthly dates represent the beginning of each month.
            </p>
          </section>

          <section className={panel}>
            <h2 className="font-semibold">4. Keyword intelligence</h2>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    {[
                      "Keyword","Numeric periods","Missing",
                      "<1","Average","Peak","Early average",
                      "Late average","Change (points)","Direction"
                    ].map(h=><th className="p-3" key={h}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {stats.map(s=>(
                    <tr className="border-t" key={s.term}>
                      <th className="p-3 font-medium">{s.term}</th>
                      <td className="p-3">{s.numericCount}/{s.periods}</td>
                      <td className="p-3">{s.missingCount}</td>
                      <td className="p-3">{s.belowOneCount}</td>
                      <td className="p-3">{fmt(s.average)}</td>
                      <td className="p-3">{fmt(s.peak)}</td>
                      <td className="p-3">{fmt(s.early)}</td>
                      <td className="p-3">{fmt(s.late)}</td>
                      <td className="p-3">{fmt(s.change)}</td>
                      <td className="p-3">{s.direction}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {stats.map(s=>(
                <article key={s.term} className="rounded-lg border p-4">
                  <h3 className="font-semibold">{s.term}</h3>

                  <p className="mt-2 text-sm">
                    Peak dates: {s.peakDates.length
                      ?s.peakDates.slice(0,5).join(", ")
                        +(s.peakDates.length>5
                          ?` (+${s.peakDates.length-5} more)`:"")
                      :"N/A"}
                  </p>

                  <p className="mt-2 text-sm">
                    {s.direction==="Rising"
                      ?"Investigate the increase with independent consumer evidence."
                      :s.direction==="Declining"
                        ?"Investigate seasonality, changing preferences or other explanations."
                        :s.direction==="Stable"
                          ?"No material index-point change under this heuristic."
                          :"Collect more comparable observations before interpreting direction."}
                  </p>
                </article>
              ))}
            </div>

            <button
              className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              disabled={!context.trim()}
              onClick={exportReport}>
              Export Trends report JSON
            </button>

            {!context.trim()&&(
              <p className="mt-2 text-xs text-slate-600">
                Enter research context before exporting.
              </p>
            )}
          </section>
        </>}
      </>}

      <section className={panel}>
        <h2 className="font-semibold">Methodology and limitations</h2>
        <div className="mt-3 space-y-2 text-sm text-slate-700">
          <p>Average = mean of numeric observations only.</p>
          <p>Change = last-window average minus first-window average.</p>
          <p>Windows contain equal numbers of rows. The middle row is omitted when the count is odd.</p>
          <p>Direction requires at least two numeric observations in each window with no missing or suppressed values in either window.</p>
          <p>Rising: at least +1 index point. Declining: at most −1 index point. Otherwise stable. This threshold is a planning heuristic, not statistical significance.</p>
          <p>This is not the official Google Trends Rising queries calculation. Partial periods, sampling, seasonality and unequal intervals may affect interpretation.</p>
          <p>Source methodology: <a className="text-teal-800 underline" href="https://support.google.com/trends/answer/4365533" target="_blank" rel="noopener noreferrer">Google Trends data FAQ</a>.</p>
        </div>
      </section>
    </main>
  );
}
