import {describe,it,expect} from "vitest";
import {
  emptyDraft,validateDraft,saveSignal,
  summarise,filterSignals,type Draft
} from "../scout/metrics";

const d:Draft={
  ...emptyDraft,
  source:"Test source",
  url:"https://example.com/research",
  date:"2026-12-09",
  observation:"Packaging concerns",
  need:"Freshness",
  hypothesis:"Resealable packaging may help",
  limitation:"Small observation sample",
  validation:"Run customer interviews"
};

describe("Alternative Data Scout",()=>{
  it("accepts complete records",()=>{
    expect(validateDraft(d).source).toBe(d.source);
  });

  it("requires public source URL",()=>{
    expect(()=>validateDraft({...d,url:""})).toThrow(/URL/);
  });

  it("accepts synthetic data without URL",()=>{
    expect(validateDraft({...d,provenance:"synthetic",url:""}).provenance)
      .toBe("synthetic");
  });

  it("rejects unsafe URL protocols",()=>{
    expect(()=>validateDraft({...d,url:"javascript:alert(1)"}))
      .toThrow(/HTTP/);
  });

  it("rejects URL credentials",()=>{
    expect(()=>validateDraft({...d,url:"https://user:pass@example.com"}))
      .toThrow(/credentials/);
  });

  it("rejects impossible dates",()=>{
    expect(()=>validateDraft({...d,date:"2026-02-30"}))
      .toThrow(/date/);
  });

  it("requires evidence limitations",()=>{
    expect(()=>validateDraft({...d,limitation:""}))
      .toThrow(/limitation/);
  });

  it("rejects duplicate observations",()=>{
    expect(()=>saveSignal(saveSignal([],d,"1"),{
      ...d,observation:" PACKAGING concerns "
    },"2")).toThrow(/Duplicate/);
  });

  it("updates without duplication",()=>{
    const rows=saveSignal(saveSignal([],d,"1"),{
      ...d,need:"Longer freshness"
    },"1");

    expect(rows).toHaveLength(1);
    expect(rows[0].need).toBe("Longer freshness");
  });

  it("separates provenance and filters records",()=>{
    const rows=saveSignal(saveSignal([],d,"1"),{
      ...d,category:"Industry reports",
      provenance:"synthetic",url:""
    },"2");

    expect(summarise(rows).public).toBe(1);
    expect(summarise(rows).synthetic).toBe(1);
    expect(filterSignals(rows,"Industry reports","freshness")).toHaveLength(1);
    expect(filterSignals(rows,"all","unrelated phrase")).toHaveLength(0);
  });
});
