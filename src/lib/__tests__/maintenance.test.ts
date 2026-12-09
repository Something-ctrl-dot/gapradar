import {describe,it,expect} from "vitest";
import {textQuality} from "../text-quality";
import {dashboardQuality,prepareDashboardData,evidenceText} from "../dashboard/quality";
import {labelSchema,selectManualSample} from "../manual-labels";
import type {JoinedReview} from "../dashboard/types";
import sample from "@/data/sample-reviews.json";
const row:JoinedReview={review_id:"A",brand:"A",product:"snack",review_text:"The pack is crisp",rating:4,language:"en",classification:{review_id:"A",sentiment:"positive",type:"praise",theme:"freshness",severity:null,confidence:.9,evidence_quote:"crisp",rationale:"Text"}};
describe("Maintenance quality checks",()=>{
 it("counts repeated text without dropping brand attribution",()=>{const q=textQuality([row,{...row,review_id:"B",brand:"B",review_text:" THE pack   is crisp "}]);expect(q.uniqueTexts).toBe(1);expect(q.excessRepeatedTexts).toBe(1);expect(q.repeatedIds.size).toBe(2);});
 it("excludes invalid labels while preserving review rows",()=>{const invalid={...row,review_id:"B",classification:{...row.classification!,review_id:"B",severity:"mild" as const}};const rows=[row,invalid];expect(dashboardQuality(rows).invalid).toBe(1);expect(prepareDashboardData(rows)[1].classification).toBeNull();expect(prepareDashboardData(rows)).toHaveLength(2);});
 it("does not accept a classification belonging to another ID",()=>{expect(dashboardQuality([{...row,review_id:"C"}]).valid).toBe(0);});
 it("rejects fabricated excerpts",()=>{expect(evidenceText({...row,classification:{...row.classification!,evidence_quote:"invented"}})).toBe("No verified excerpt");});
 it("requires deliberate valid labels and appropriate severity",()=>{const v={review_id:"A",sentiment:"positive",type:"praise",theme:"freshness",severity:null};expect(labelSchema.safeParse(v).success).toBe(true);expect(labelSchema.safeParse({...v,sentiment:""}).success).toBe(false);expect(labelSchema.safeParse({...v,type:"complaint"}).success).toBe(false);expect(labelSchema.safeParse({...v,severity:"mild"}).success).toBe(false);});
 it("selects 100 distinct sample texts with language quotas",()=>{const rows=selectManualSample(sample);expect(rows).toHaveLength(100);expect(textQuality(rows).uniqueTexts).toBe(100);expect(rows.filter(r=>r.language==="en")).toHaveLength(34);expect(rows.filter(r=>r.language==="hi")).toHaveLength(33);expect(rows.filter(r=>r.language==="hinglish")).toHaveLength(33);expect(selectManualSample([...sample].reverse())).toEqual(rows);});
});
