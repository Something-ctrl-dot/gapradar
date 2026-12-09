import {describe,it,expect,vi} from "vitest";
vi.mock("server-only",()=>({}));
import {validExcerpt,validateCompleteBatch} from "../ai/orchestrator";
import {checkStrategist} from "../agents/guardrails";
import type {StrategistOutput} from "../agents/types";
const review={review_id:"r1",text:"The zip lock failed after opening.",language:"en"};
const label={review_id:"r1",sentiment:"negative",type:"complaint",theme:"packaging",severity:"moderate",confidence:.9,evidence_quote:review.text,rationale:"Seal failed"};
const strategy:StrategistOutput={actions:(["Marketing","Sales","Offer"] as const).map(action_type=>({action_type,action_title:"Pilot",objective:"Test",target_audience_hypothesis:"Interested shoppers",customer_problem_addressed:"Freshness uncertainty",value_proposition:"Share feedback",recommended_channel:"Email",campaign_message:"Tell us your experience",execution_steps:["Collect feedback"],suggested_kpis:["Response rate"],experiment_design:{hypothesis:"Test interest",test_group:"Test",comparison_group:"Control",measurement_period:"Assumption: 4 weeks",primary_success_metric:"Response rate",decision_rule:"Review costs and approve before rollout"},assumptions:["Costs unknown"],operational_dependencies:["Approval"],risks:["Limited sample"],evidence_review_ids:["r1"]}))};
describe("Final maintenance",()=>{
 it("rejects empty, partial and fabricated excerpts",()=>{for(const q of ["","The zip lo","The zip lock fail","invented quote"])expect(validExcerpt(review.text,q)).toBe(false);});
 it("accepts full short reviews and exact complete excerpts",()=>{expect(validExcerpt("Good","Good")).toBe(true);expect(validExcerpt(review.text,"The zip lock failed")).toBe(true);expect(validExcerpt("नमकीन बासी हो गया","नमकीन बासी हो गया")).toBe(true);});
 it("requires all batch IDs exactly once",()=>{expect(validateCompleteBatch([label],[review])).toHaveLength(1);expect(()=>validateCompleteBatch([],[review])).toThrow();expect(()=>validateCompleteBatch([label,label],[review,{...review,review_id:"r2"}])).toThrow();expect(()=>validateCompleteBatch([{...label,review_id:"r2"}],[review])).toThrow();});
 it("blocks unsupported percentage targets",()=>{const s=structuredClone(strategy);s.actions[0].experiment_design.hypothesis="Increase by 10%";expect(checkStrategist(s,["r1"]).some(i=>i.category==="numerical")).toBe(true);});
 it("blocks rollout without cost review",()=>{const s=structuredClone(strategy);s.actions[0].experiment_design.decision_rule="Scale if interest improves";expect(checkStrategist(s,["r1"]).some(i=>i.category==="commercial")).toBe(true);});
 it("allows conditional non-numeric pilot",()=>{expect(checkStrategist(strategy,["r1"])).toEqual([]);});
});
