import {describe,it,expect} from "vitest";
import {analyse,countMentions,sourceExcerpts,syntheticExample,type Answer,type Review} from "../geo/metrics";
const a:Answer={id:1,provider:"Test fixture",prompt:"Which snack?",text:"Sample Brand A is affordable. I recommend Sample Brand A. Sample Brand B is not recommended."};
const b:Answer={id:2,provider:"Test fixture",prompt:"Which snack?",text:"sample brand B has a resealable pack."};
const review:Review={answerId:1,brand:"Sample Brand A",decision:"recommended",recommendation:"I recommend Sample Brand A.",strength:"Sample Brand A is affordable.",weakness:""};
const other:Review={answerId:1,brand:"Sample Brand B",decision:"not recommended",recommendation:"Sample Brand B is not recommended.",strength:"",weakness:""};
describe("GEO pasted-answer evaluation",()=>{
 it("counts repeated and case-insensitive mentions",()=>expect(countMentions(a.text,"Sample Brand A")).toBe(2));
 it("does not match longer names",()=>expect(countMentions("Sample Brand AB", "Sample Brand A")).toBe(0));
 it("supports whitespace variations",()=>expect(countMentions("Sample  Brand\nA", "Sample Brand A")).toBe(1));
 it("computes visibility per answer",()=>expect(analyse([a,b],[]).stats[1].visibility).toBe(100));
 it("does not infer recommendations from mentions",()=>expect(analyse([a],[]).stats[0].recommended).toBeNull());
 it("withholds recommendation shares while review is incomplete",()=>expect(analyse([a],[review]).stats[0].recommendationShare).toBeNull());
 it("calculates confirmed recommendation share",()=>expect(analyse([a],[review,other]).stats[0].recommendationShare).toBe(100));
 it("uses N/A when no recommendations exist",()=>expect(analyse([a],[{...review,decision:"unclear"},other]).stats[0].recommendationShare).toBeNull());
 it("rejects invented excerpts",()=>expect(()=>analyse([a],[{...review,strength:"invented"}])).toThrow());
 it("rejects missing endorsement evidence",()=>expect(()=>analyse([a],[{...review,recommendation:""}])).toThrow());
 it("rejects duplicate annotations",()=>expect(()=>analyse([a],[review,review])).toThrow());
 it("rejects missing answers",()=>expect(()=>analyse([],[])).toThrow());
 it("reports zero visibility with no matching names",()=>expect(analyse([{...a,text:"No listed names"}],[]).stats[0].visibility).toBe(0));
});

describe("GEO brand attribution regression",()=>{
 it("rejects wrong recommendation",()=>expect(()=>analyse([a],[{...other,decision:"recommended",recommendation:review.recommendation}])).toThrow(/Sample Brand B/));

 it("rejects wrong strength",()=>expect(()=>analyse([a],[{...other,strength:review.strength}])).toThrow(/Sample Brand B/));

 it("rejects wrong weakness",()=>expect(()=>analyse([a],[{...review,weakness:other.recommendation}])).toThrow(/Sample Brand A/));

 it("rejects ambiguous multiple brands",()=>expect(()=>analyse([a],[{...review,strength:a.text}])).toThrow(/no other tracked brand/));

 it("selects exact single-brand sentences",()=>expect(sourceExcerpts(a.text,"Sample Brand A")).toEqual(["Sample Brand A is affordable.","I recommend Sample Brand A."]));

 it("allows lowercase names",()=>expect(analyse([b],[{...other,answerId:2,decision:"unclear",recommendation:"",strength:b.text}]).stats[1].strengths).toHaveLength(1));

 it("loads unreviewed synthetic examples",()=>{const r=analyse(syntheticExample(),[]);expect(r.answerCount).toBe(2);expect(r.totalMentions).toBe(6);expect(r.eligible).toBe(5);expect(r.reviewed).toBe(0);});
});
