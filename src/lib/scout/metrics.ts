export const categories = [
  "Search trends",
  "Public social discussions",
  "Competitor listings",
  "Marketplace observations",
  "Industry reports",
  "Other"
] as const;

export type Category = typeof categories[number];

export type Draft = {
  category: Category;
  provenance: "public" | "synthetic";
  source: string;
  url: string;
  date: string;
  observation: string;
  need: string;
  hypothesis: string;
  limitation: string;
  validation: string;
};

export type Signal = Draft & {id:string};

export const emptyDraft: Draft = {
  category:"Search trends",
  provenance:"public",
  source:"",url:"",date:"",
  observation:"",need:"",
  hypothesis:"",limitation:"",
  validation:""
};

const normalise=(s:string)=>
  s.trim().replace(/\s+/g," ").toLowerCase();

export function validateDraft(d:Draft):Draft {
  if(!categories.includes(d.category))
    throw new Error("Invalid category.");

  if(!["public","synthetic"].includes(d.provenance))
    throw new Error("Invalid provenance.");

  const clean={...d};

  for(const k of [
    "source","observation","need",
    "hypothesis","limitation","validation"
  ] as const){
    clean[k]=d[k].trim();

    if(!clean[k] || clean[k].length>2000)
      throw new Error(`${k}: enter 1–2,000 characters.`);
  }

  const date=new Date(d.date+"T00:00:00Z");

  if(!/^\d{4}-\d{2}-\d{2}$/.test(d.date) ||
     !Number.isFinite(date.getTime()) ||
     date.toISOString().slice(0,10)!==d.date)
    throw new Error("Invalid observation date.");

  clean.url=d.url.trim();

  if(d.provenance==="public" && !clean.url)
    throw new Error("Public observations require a source URL.");

  if(d.provenance==="synthetic" && clean.url)
    throw new Error("Synthetic observations cannot claim a public source.");

  if(clean.url){
    let u:URL;

    try{
      u=new URL(clean.url);
    }catch{
      throw new Error("Invalid source URL.");
    }

    if(!["http:","https:"].includes(u.protocol) ||
       u.username || u.password || clean.url.length>2000)
      throw new Error("Use an HTTP or HTTPS URL without credentials.");

    u.hash="";
    clean.url=u.href;
  }

  return clean;
}

export function saveSignal(
  current:Signal[],draft:Draft,id:string
):Signal[]{
  const d=validateDraft(draft);

  if(!id.trim())throw new Error("Missing identifier.");

  if(current.some(s=>
    s.id!==id &&
    s.provenance===d.provenance &&
    (s.url||normalise(s.source))===(d.url||normalise(d.source)) &&
    normalise(s.observation)===normalise(d.observation)
  ))throw new Error("Duplicate observation.");

  const record={...d,id};

  if(current.some(s=>s.id===id))
    return current.map(s=>s.id===id?record:s);

  if(current.length>=100)
    throw new Error("Maximum 100 observations.");

  return [...current,record];
}

export function summarise(signals:Signal[]){
  return {
    total:signals.length,
    public:signals.filter(s=>s.provenance==="public").length,
    synthetic:signals.filter(s=>s.provenance==="synthetic").length,
    categories:categories.map(category=>({
      category,
      count:signals.filter(s=>s.category===category).length
    }))
  };
}

export function filterSignals(
  signals:Signal[],category:Category|"all",search:string
){
  return signals.filter(s=>
    (category==="all" || s.category===category) &&
    normalise([
      s.source,s.observation,s.need,s.hypothesis,
      s.limitation,s.validation
    ].join(" ")).includes(normalise(search))
  );
}
