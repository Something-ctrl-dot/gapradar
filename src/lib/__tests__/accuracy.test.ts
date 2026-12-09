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
