import {describe,it,expect} from "vitest";

import {
  parseReviews,findReviews,makePersona
} from "../personas/metrics";

const reviews=parseReviews([
  {review_id:"R1",brand:"A",text:"The snacks lose freshness."},
  {review_id:"R2",brand:"B",text:"The packet should preserve crunch."},
  {review_id:"R3",brand:"C",text:" THE snacks lose freshness. "},
  {review_id:"R4",brand:"A",text:"The price is high."}
]);

const rationale="Both reviews concern freshness after opening.";

describe("Evidence-linked personas",()=>{
  it("reads review identifiers and source text",()=>{
    expect(reviews[0].id).toBe("R1");
    expect(reviews[0].text).toBe("The snacks lose freshness.");
  });

  it("supports alternative review field names",()=>{
    expect(parseReviews([
      {id:"X",brand:"A",review_text:"Example"}
    ])[0].text).toBe("Example");
  });

  it("rejects missing review content",()=>{
    expect(()=>parseReviews([
      {id:"X",brand:"A",text:""}
    ])).toThrow();
  });

  it("rejects duplicate identifiers",()=>{
    expect(()=>parseReviews([
      {id:"X",brand:"A",text:"First"},
      {id:"X",brand:"B",text:"Second"}
    ])).toThrow(/Duplicate/);
  });

  it("filters source records by keyword",()=>{
    expect(findReviews(reviews,"FRESHNESS","")).toHaveLength(2);
  });

  it("filters source records by brand",()=>{
    expect(findReviews(reviews,"price","A")).toHaveLength(1);
    expect(findReviews(reviews,"price","B")).toHaveLength(0);
  });

  it("generates a simulated evidence-linked persona",()=>{
    const p=makePersona(
      reviews,["R1","R2"],"freshness",rationale,true
    );

    expect(p.persona).toBe("Freshness Seeker");
    expect(p.evidenceCount).toBe(2);
    expect(p.evidence).toEqual(reviews.slice(0,2));
    expect(p.status).toContain("SIMULATED");
  });

  it("requires more than one selected review",()=>{
    expect(()=>makePersona(
      reviews,["R1"],"freshness",rationale,true
    )).toThrow(/between 2 and 6/);
  });

  it("rejects unknown source IDs",()=>{
    expect(()=>makePersona(
      reviews,["R1","missing"],"freshness",rationale,true
    )).toThrow(/Unknown review/);
  });

  it("rejects normalised duplicate evidence",()=>{
    expect(()=>makePersona(
      reviews,["R1","R3"],"freshness",rationale,true
    )).toThrow(/Duplicate review text/);
  });

  it("requires human confirmation",()=>{
    expect(()=>makePersona(
      reviews,["R1","R2"],"freshness",rationale,false
    )).toThrow(/Confirm/);
  });

  it("requires a research rationale",()=>{
    expect(()=>makePersona(
      reviews,["R1","R2"],"freshness"," ",true
    )).toThrow(/rationale/);
  });
});
