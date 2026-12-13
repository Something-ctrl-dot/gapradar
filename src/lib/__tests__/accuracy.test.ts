import {describe,it,expect} from "vitest";
import {evaluate,confusion,getHumanLabels} from "../accuracy/metrics";
const cohort=[{review_id:"A",review_text:"Stale snack",brand:"A",language:"en"},{review_id:"B",review_text:"Nice taste",brand:"B",language:"hi"}];
const a={review_id:"A",sentiment:"negative",type:"complaint",theme:"freshness",severity:"moderate"};
const b={review_id:"B",sentiment:"positive",type:"praise",theme:"taste",severity:null};
const labels=getHumanLabels(cohort,[a,b]);
const prediction=(label:object)=>({...label,confidence:0.8,evidence_quote:"review",rationale:"test fixture"});
describe("Accuracy scorecard",()=>{
  it("matches by ID, not row order",()=>expect(evaluate(cohort,labels,[prediction(b),prediction(a)]).overall.exact.accuracy).toBe(100));
  it("counts missing predictions as wrong",()=>{const m=evaluate(cohort,labels,[prediction(a)]).overall;expect(m.exact.accuracy).toBe(50);expect(m.exact.validOnlyAccuracy).toBe(100);expect(m.missing).toBe(1);});
  it("counts invalid predictions as wrong",()=>expect(evaluate(cohort,labels,[prediction({...a,severity:null}),prediction(b)]).overall.invalid).toBe(1));
  it("does not choose arbitrarily among duplicate predictions",()=>expect(evaluate(cohort,labels,[prediction(a),prediction(a),prediction(b)]).overall.duplicate).toBe(1));
  it("excludes praise from severity denominator",()=>expect(evaluate(cohort,labels,[prediction(a),prediction(b)]).overall.severity.total).toBe(1));
  it("returns N/A for absent language",()=>expect(evaluate(cohort,labels,[]).languages[2].exact.accuracy).toBeNull());
  it("counts confusion matrix errors with missing bucket",()=>{const m=confusion(evaluate(cohort,labels,[prediction({...a,theme:"price"})]).rows,"theme");expect(m.counts[m.actual.indexOf("freshness")][m.predicted.indexOf("price")]).toBe(1);expect(m.counts[m.actual.indexOf("taste")][m.predicted.indexOf("[missing]")]).toBe(1);});
  it("refuses incomplete ground truth",()=>expect(()=>evaluate(cohort,getHumanLabels(cohort,[a]),[])).toThrow());
  it("rejects duplicate human labels",()=>expect(()=>getHumanLabels(cohort,[a,a])).toThrow());
  it("rejects labels outside the cohort",()=>expect(()=>getHumanLabels(cohort,[{...a,review_id:"X"}])).toThrow());
});


describe("Model attribution and evidence policy (synthetic fixtures)",()=>{
  const gemini={provider:"gemini",model:"fixture-gemini"};
  const groq={provider:"groq",model:"fixture-groq"};
  const pa={...prediction(a),...gemini,evidence_quote:"Stale snack"};
  const pb={...prediction(b),...groq,evidence_quote:"Nice taste"};
  it("groups by recorded provider and model rather than run metadata",()=>{
    const result=evaluate(cohort,labels,[pb,pa]);
    expect(result.models.map(m=>[m.attribution,m.total,m.exact.correct])).toEqual([[gemini,1,1],[groq,1,1]]);
    expect(result.rows[0].attribution).toEqual(gemini);
  });
  it("separates different models from the same provider",()=>{
    const result=evaluate(cohort,labels,[pa,{...pb,provider:"gemini",model:"other"}]);
    expect(result.models).toHaveLength(2);
  });
  it("keeps invalid predictions in their recorded model denominator",()=>{
    const m=evaluate(cohort,labels,[{...pa,severity:null},pb]).models.find(m=>m.attribution?.provider==="gemini")!;
    expect(m.invalid).toBe(1);expect(m.exact.accuracy).toBe(0);expect(m.exact.validOnlyAccuracy).toBeNull();
  });
  it("does not assign missing predictions to a model",()=>{
    const result=evaluate(cohort,labels,[pa]);
    const m=result.models.find(m=>!m.attribution)!;
    expect(m.missing).toBe(1);expect(m.total).toBe(1);expect(m.exact.accuracy).toBe(0);
    expect(result.models.reduce((sum,g)=>sum+g.total,0)).toBe(cohort.length);
  });
  it("puts duplicate predictions into unknown attribution",()=>{
    const m=evaluate(cohort,labels,[pa,{...pa,...groq},pb]).models.find(m=>!m.attribution)!;
    expect(m.duplicate).toBe(1);expect(m.exact.correct).toBe(0);
  });
  it("keeps valid predictions with unknown provenance in accuracy",()=>{
    const m=evaluate(cohort,labels,[{...pa,provider:"mixed"},pb]).models.find(m=>!m.attribution)!;
    expect(m.valid).toBe(1);expect(m.exact.accuracy).toBe(100);
  });
  it("does not use blank or cache attribution as a model",()=>{
    const result=evaluate(cohort,labels,[{...pa,model:"  "},{...pb,provider:"cache"}]);
    expect(result.models).toHaveLength(1);expect(result.models[0].attribution).toBeNull();
  });
  it("preserves the original schema policy and offers stricter evidence rejection",()=>{
    const predictions=[{...pa,evidence_quote:"invented"},pb];
    const original=evaluate(cohort,labels,predictions);
    const strict=evaluate(cohort,labels,predictions,"evidence");
    expect(original.policy).toBe("schema");expect(original.overall.exact.accuracy).toBe(100);
    expect(strict.overall.invalidEvidence).toBe(1);expect(strict.overall.exact.accuracy).toBe(50);
    expect(strict.overall.exact.validOnlyAccuracy).toBe(100);
    expect(strict.models.find(m=>m.attribution?.provider==="gemini")?.invalidEvidence).toBe(1);
    expect(confusion(strict.rows,"theme").predicted).toContain("[invalid-evidence]");
  });
  it("accepts full exact source excerpts under the strict policy",()=>{
    expect(evaluate(cohort,labels,[pa,pb],"evidence").overall.exact.accuracy).toBe(100);
  });
  it("rejects fragments that are too short or cut a word boundary",()=>{
    const source={...cohort[0],review_text:"A very stale snack with unpleasant aftertaste."};
    const group=[source,cohort[1]];
    for(const quote of ["stale","very stale snack with unpleasant aftertast"]){
      expect(evaluate(group,labels,[{...pa,evidence_quote:quote},pb],"evidence").overall.invalidEvidence).toBe(1);
    }
  });
  it("keeps human-defined severity eligibility per model",()=>{
    const m=evaluate(cohort,labels,[pa,pb]).models.find(m=>m.attribution?.provider==="groq")!;
    expect(m.severity.total).toBe(0);expect(m.severity.accuracy).toBeNull();
  });
  it("computes macro F1 for supported classes including missing errors",()=>{
    const result=evaluate(cohort,labels,[pa]);
    expect(result.overall.macroF1.theme).toBe(50);
    expect(result.overall.macroF1.severity).toBe(100);
    expect(result.languages.find(l=>l.language==="hinglish")?.macroF1.theme).toBeNull();
  });
});
