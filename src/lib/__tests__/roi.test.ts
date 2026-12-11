import {describe,it,expect} from "vitest";
import {calculateROI,example} from "../roi/metrics";

describe("Marketing ROI calculator",()=>{
  it("computes incremental profit",()=>{
    expect(calculateROI(example).scenarios.map(s=>s.profit))
      .toEqual([-5000,0,10000]);
  });

  it("computes initiative ROI",()=>{
    expect(calculateROI(example).scenarios.map(s=>s.roi))
      .toEqual([-50,0,100]);
  });

  it("computes incremental orders and revenue",()=>{
    const r=calculateROI(example).scenarios[1];
    expect(r.orders).toBe(100);
    expect(r.revenue).toBe(25000);
    expect(r.variableCost).toBe(15000);
  });

  it("computes break-even",()=>{
    const r=calculateROI(example);
    expect(r.breakEven).toBe(100);
    expect(r.breakEvenGrowth).toBe(10);
  });

  it("rounds break-even orders upward",()=>{
    expect(calculateROI({...example,implementation:2001}).breakEven)
      .toBe(101);
  });

  it("withholds ratios for zero spend",()=>{
    const r=calculateROI({
      ...example,marketing:0,implementation:0
    });
    expect(r.scenarios[1].roi).toBeNull();
    expect(r.scenarios[1].incrementalRevenueToMarketing).toBeNull();
    expect(r.breakEven).toBe(0);
  });

  it("rejects achievable break-even with negative contribution",()=>{
    expect(calculateROI({...example,variableCost:300}).breakEven)
      .toBeNull();
  });

  it("rejects unordered scenarios",()=>{
    expect(()=>calculateROI({...example,pessimistic:30}))
      .toThrow();
  });

  it("rejects negative costs",()=>{
    expect(()=>calculateROI({...example,marketing:-1}))
      .toThrow();
  });

  it("rejects non-finite numbers",()=>{
    expect(()=>calculateROI({...example,base:NaN}))
      .toThrow();
  });

  it("rejects fractional baseline orders",()=>{
    expect(()=>calculateROI({...example,baseline:1.5}))
      .toThrow();
  });

  it("models a zero-growth loss correctly",()=>{
    const r=calculateROI({...example,pessimistic:0});
    expect(r.scenarios[0].profit).toBe(-10000);
    expect(r.scenarios[0].roi).toBe(-100);
  });
});
