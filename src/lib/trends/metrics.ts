export type Score = number | "<1" | null;

export type TrendRow = {
  date:string;
  values:Score[];
};

export type Dataset = {
  interval:string;
  terms:string[];
  metadata:string[];
  rows:TrendRow[];
};

export const syntheticCSV=`Category: Synthetic demonstration

Month,Protein snacks,Millet snacks,Baked snacks
2026-01,30,25,60
2026-02,40,30,55
2026-03,50,35,50
2026-04,60,40,45
2026-05,70,45,40
2026-06,80,50,35`;

function parseCSV(text:string):string[][]{
  if(text.length>2_000_000)
    throw new Error("CSV exceeds the 2 MB character limit.");

  const rows:string[][]=[];
  let row:string[]=[];
  let cell="";
  let quoted=false;
  let closed=false;

  const finishCell=()=>{
    row.push(cell.trim());
    cell="";
    closed=false;
  };

  const finishRow=()=>{
    finishCell();
    if(row.some(Boolean))rows.push(row);
    row=[];
  };

  text=text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");

  for(let i=0;i<text.length;i++){
    const c=text[i];

    if(quoted){
      if(c==='"'){
        if(text[i+1]==='"'){
          cell+='"';
          i++;
        }else{
          quoted=false;
          closed=true;
        }
      }else{
        cell+=c;
      }

    }else if(c===","){
      finishCell();

    }else if(c==="\n"){
      finishRow();

    }else if(closed){
      if(!/\s/.test(c))
        throw new Error("Unexpected text after quoted CSV field.");

    }else if(c==='"'){
      if(cell.trim())
        throw new Error("Invalid CSV quotation.");

      cell="";
      quoted=true;

    }else{
      cell+=c;
    }
  }

  if(quoted)throw new Error("Unclosed CSV quotation.");

  finishRow();

  return rows;
}

function parseDate(raw:string,interval:string){
  const date=interval==="month" && /^\d{4}-\d{2}$/.test(raw)
    ?raw+"-01":raw;

  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))
    throw new Error("Unsupported date: "+raw);

  const d=new Date(date+"T00:00:00Z");

  if(!Number.isFinite(d.getTime()) ||
     d.toISOString().slice(0,10)!==date)
    throw new Error("Invalid calendar date: "+raw);

  return date;
}

function parseScore(raw:string):Score{
  if(raw==="")return null;
  if(raw==="<1")return "<1";

  if(!/^\d+(?:\.\d+)?$/.test(raw))
    throw new Error("Invalid search-interest score: "+raw);

  const value=Number(raw);

  if(!Number.isFinite(value)||value<0||value>100)
    throw new Error("Interest scores must be between 0 and 100.");

  return value;
}

export function parseTrends(text:string):Dataset{
  const records=parseCSV(text);

  const header=records.findIndex(r=>
    ["day","week","month","date"].includes(
      r[0]?.toLowerCase()
    ) && r.length>=2
  );

  if(header<0)
    throw new Error("Upload an English Interest over time CSV with Day, Week, Month or Date as its first column.");

  const interval=records[header][0].toLowerCase();
  const terms=records[header].slice(1);

  if(terms.length>8 || terms.some(t=>!t||t.length>300))
    throw new Error("Use between 1 and 8 non-empty keyword columns.");

  if(new Set(terms.map(t=>t.toLowerCase())).size!==terms.length)
    throw new Error("Duplicate keyword columns.");

  const body=records.slice(header+1);

  if(body.length<2||body.length>5000)
    throw new Error("CSV must contain 2–5,000 data rows.");

  const rows=body.map(r=>{
    if(r.length!==terms.length+1)
      throw new Error("Inconsistent CSV column count.");

    return {
      date:parseDate(r[0],interval),
      values:r.slice(1).map(parseScore)
    };
  }).sort((a,b)=>a.date.localeCompare(b.date));

  if(new Set(rows.map(r=>r.date)).size!==rows.length)
    throw new Error("Duplicate dates are not supported.");

  return {
    interval,
    terms,
    metadata:records.slice(0,header).map(r=>r.join(",")),
    rows
  };
}

export function filterDates(
  dataset:Dataset,start:string,end:string
){
  return dataset.rows.filter(r=>
    (!start||r.date>=start)&&(!end||r.date<=end)
  );
}

const numeric=(values:Score[])=>values.filter(
  (v):v is number=>typeof v==="number"
);

const mean=(values:number[])=>values.length
  ?values.reduce((a,b)=>a+b,0)/values.length:null;

export function analyseTrends(
  dataset:Dataset,rows:TrendRow[]
){
  const half=Math.floor(rows.length/2);

  return dataset.terms.map((term,i)=>{
    const values=rows.map(r=>r.values[i]);
    const observed=numeric(values);
    const average=mean(observed);

    const first=numeric(values.slice(0,half));
    const last=numeric(values.slice(-half));

    const comparable=half>=2 &&
      first.length===half && last.length===half;

    const early=comparable?mean(first):null;
    const late=comparable?mean(last):null;

    const change=early!==null&&late!==null
      ?late-early:null;

    const peak=observed.length
      ?Math.max(...observed):null;

    return {
      term,
      periods:rows.length,
      numericCount:observed.length,
      missingCount:values.filter(v=>v===null).length,
      belowOneCount:values.filter(v=>v==="<1").length,
      average,
      peak,
      peakDates:peak===null?[]:rows.filter(
        r=>r.values[i]===peak
      ).map(r=>r.date),
      windowSize:half,
      early,
      late,
      change,
      direction:change===null?"Insufficient data":
        change>=1?"Rising":
        change<=-1?"Declining":"Stable"
    };
  });
}
