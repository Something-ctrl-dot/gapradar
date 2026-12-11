import {describe,it,expect} from "vitest";
import {
  parseTrends,filterDates,analyseTrends,syntheticCSV
} from "../trends/metrics";

const dataset=parseTrends(syntheticCSV);

describe("Google Trends CSV analyser",()=>{
  it("imports metadata and monthly dates",()=>{
    expect(dataset.rows).toHaveLength(6);
    expect(dataset.terms).toHaveLength(3);
    expect(dataset.rows[0].date).toBe("2026-01-01");
    expect(dataset.metadata).toHaveLength(1);
  });

  it("computes average and peak scores",()=>{
    const s=analyseTrends(dataset,dataset.rows);
    expect(s.map(r=>r.average)).toEqual([55,37.5,47.5]);
    expect(s.map(r=>r.peak)).toEqual([80,50,60]);
  });

  it("computes index-point changes",()=>{
    const s=analyseTrends(dataset,dataset.rows);
    expect(s.map(r=>r.change)).toEqual([30,15,-15]);
    expect(s.map(r=>r.direction)).toEqual([
      "Rising","Rising","Declining"
    ]);
  });

  it("filters inclusive date ranges",()=>{
    expect(filterDates(
      dataset,"2026-03-01","2026-06-01"
    )).toHaveLength(4);
  });

  it("preserves missing, suppressed and zero values",()=>{
    const d=parseTrends(
      "Day,A\n2026-01-01,0\n2026-01-02,<1\n2026-01-03,\n2026-01-04,20"
    );
    const s=analyseTrends(d,d.rows)[0];
    expect(s.numericCount).toBe(2);
    expect(s.missingCount).toBe(1);
    expect(s.belowOneCount).toBe(1);
    expect(s.average).toBe(10);
    expect(s.change).toBeNull();
  });

  it("handles quoted headers containing commas",()=>{
    const d=parseTrends(
      'Week,"Protein, snacks"\n2026-01-01,20\n2026-01-08,30'
    );
    expect(d.terms[0]).toBe("Protein, snacks");
  });

  it("rejects invalid scores",()=>{
    expect(()=>parseTrends(
      "Day,A\n2026-01-01,101\n2026-01-02,20"
    )).toThrow(/100/);
  });

  it("rejects invalid calendar dates",()=>{
    expect(()=>parseTrends(
      "Day,A\n2026-02-30,20\n2026-03-01,30"
    )).toThrow(/date/);
  });

  it("rejects duplicate dates",()=>{
    expect(()=>parseTrends(
      "Day,A\n2026-01-01,20\n2026-01-01,30"
    )).toThrow(/Duplicate dates/);
  });

  it("rejects inconsistent column counts",()=>{
    expect(()=>parseTrends(
      "Day,A,B\n2026-01-01,20\n2026-01-02,30,40"
    )).toThrow(/column count/);
  });

  it("rejects duplicate keyword headers",()=>{
    expect(()=>parseTrends(
      "Day,A,a\n2026-01-01,20,30\n2026-01-02,30,40"
    )).toThrow(/Duplicate keyword/);
  });

  it("withholds direction for short date ranges",()=>{
    const s=analyseTrends(dataset,dataset.rows.slice(0,3));
    expect(s[0].direction).toBe("Insufficient data");
    expect(s[0].change).toBeNull();
  });

  it("handles empty date selections",()=>{
    const s=analyseTrends(dataset,[]);
    expect(s[0].average).toBeNull();
    expect(s[0].peak).toBeNull();
  });

  it("excludes the middle row for odd windows",()=>{
    const d=parseTrends(
      "Day,A\n2026-01-01,10\n2026-01-02,10\n2026-01-03,100\n2026-01-04,11\n2026-01-05,11"
    );
    const s=analyseTrends(d,d.rows)[0];
    expect(s.early).toBe(10);
    expect(s.late).toBe(11);
    expect(s.change).toBe(1);
  });
});
