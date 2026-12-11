export type Review = {
  id:string;
  brand:string;
  text:string;
};

export const themes = {
  freshness:{
    name:"Freshness Seeker",
    search:"fresh",
    motivation:"Snacks that retain freshness and crunch.",
    product:"Investigate packaging and freshness preservation.",
    message:"Explore messaging around freshness after opening.",
    validation:"Run a controlled packaging and freshness test."
  },
  price:{
    name:"Value-conscious Buyer",
    search:"price",
    motivation:"A satisfactory balance of price and perceived value.",
    product:"Test affordable packs and value-oriented bundles.",
    message:"Explore transparent value-for-money messaging.",
    validation:"Test willingness to pay and actual purchase choices."
  },
  nutrition:{
    name:"Nutrition-focused Buyer",
    search:"protein",
    motivation:"Clear and relevant nutritional information.",
    product:"Investigate nutritional formulation and label clarity.",
    message:"Test accurate, substantiated nutrition messaging.",
    validation:"Run label comprehension and product preference tests."
  },
  convenience:{
    name:"Convenience Seeker",
    search:"pack",
    motivation:"Convenient storage, opening and consumption.",
    product:"Investigate practical packaging and portable formats.",
    message:"Test convenience-focused product demonstrations.",
    validation:"Observe product usage and compare packaging formats."
  },
  taste:{
    name:"Taste-first Buyer",
    search:"taste",
    motivation:"A satisfying and consistent sensory experience.",
    product:"Investigate flavour and texture improvements.",
    message:"Test sensory-focused messaging without unsupported claims.",
    validation:"Conduct blinded taste and preference tests."
  },
  quantity:{
    name:"Quantity-conscious Buyer",
    search:"quantity",
    motivation:"Portion sizes that meet consumption expectations.",
    product:"Test alternative pack sizes and portion formats.",
    message:"Explore clear pack-size and quantity communication.",
    validation:"Compare portion satisfaction and purchase choices."
  }
} as const;

export type Theme = keyof typeof themes;

export const normalise=(s:string)=>
  s.normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();

function readString(
  row:Record<string,unknown>,
  keys:string[]
):string{
  for(const key of keys){
    const value=row[key];
    if(typeof value==="string"&&value.trim())return value;
  }
  return "";
}

export function parseReviews(raw:unknown):Review[]{
  let records:unknown=raw;

  if(raw&&typeof raw==="object"&&!Array.isArray(raw)){
    const wrapper=raw as Record<string,unknown>;
    records=wrapper.reviews??wrapper.data;
  }

  if(!Array.isArray(records)||!records.length||records.length>5000)
    throw new Error("Expected a supported review dataset.");

  const reviews=records.map((item,index)=>{
    if(!item||typeof item!=="object")
      throw new Error(`Invalid review at row ${index+1}.`);

    const row=item as Record<string,unknown>;

    const id=readString(row,[
      "review_id","id","reviewId"
    ]).trim();

    const brand=readString(row,[
      "brand","brand_name","brandName"
    ]).trim();

    const text=readString(row,[
      "text","review_text","review","reviewText","content"
    ]);

    if(!id||!brand||!text.trim())
      throw new Error(`Missing review fields at row ${index+1}.`);

    return {id,brand,text};
  });

  if(new Set(reviews.map(r=>r.id)).size!==reviews.length)
    throw new Error("Duplicate review identifiers.");

  return reviews;
}

export function findReviews(
  reviews:Review[],query:string,brand:string
){
  const q=normalise(query);

  return reviews.filter(r=>
    (!brand||r.brand===brand)&&
    (!q||normalise(
      `${r.id} ${r.text}`
    ).includes(q))
  );
}

export function makePersona(
  reviews:Review[],
  selectedIds:string[],
  theme:Theme,
  rationale:string,
  confirmed:boolean
){
  if(!confirmed)
    throw new Error("Confirm that the selected reviews support the chosen theme.");

  if(!Object.prototype.hasOwnProperty.call(themes,theme))
    throw new Error("Invalid persona theme.");

  if(selectedIds.length<2||selectedIds.length>6)
    throw new Error("Select between 2 and 6 reviews.");

  if(new Set(selectedIds).size!==selectedIds.length)
    throw new Error("Duplicate review selection.");

  const evidence=selectedIds.map(id=>{
    const review=reviews.find(r=>r.id===id);

    if(!review)throw new Error(`Unknown review: ${id}`);

    return review;
  });

  if(new Set(evidence.map(r=>normalise(r.text))).size!==evidence.length)
    throw new Error("Duplicate review text cannot count as separate evidence.");

  const explanation=rationale.trim();

  if(!explanation||explanation.length>2000)
    throw new Error("Provide a rationale of 1–2,000 characters.");

  const template=themes[theme];

  return {
    status:"SIMULATED PERSONA — RESEARCH HYPOTHESIS",
    method:"Human-selected synthetic review evidence and rule-based hypotheses",
    theme,
    persona:template.name,
    rationale:explanation,
    evidenceCount:evidence.length,
    sourceRecordCount:reviews.length,
    evidence:evidence.map(r=>({...r})),
    hypotheses:{
      potentialMotivation:template.motivation,
      productOpportunity:template.product,
      messagingOpportunity:template.message,
      validationPlan:template.validation
    },
    limitations:[
      "All selected reviews are synthetic.",
      "This is not an actual customer or validated market segment.",
      "No age, income, gender, occupation or segment size inferred.",
      "Exact normalised duplicates are excluded from selected evidence.",
      "Translations and paraphrases may still express the same underlying idea.",
      "Marketing hypotheses require independent validation."
    ]
  };
}
