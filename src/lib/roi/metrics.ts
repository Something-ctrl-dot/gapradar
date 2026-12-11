export type Inputs = {
  baseline: number;
  revenue: number;
  variableCost: number;
  marketing: number;
  implementation: number;
  pessimistic: number;
  base: number;
  optimistic: number;
};

export const example: Inputs = {
  baseline:1000,
  revenue:250,
  variableCost:150,
  marketing:8000,
  implementation:2000,
  pessimistic:5,
  base:10,
  optimistic:20
};

export function calculateROI(x: Inputs) {
  for (const n of Object.values(x)) {
    if (!Number.isFinite(n) || n < 0 || n > 1e9)
      throw new Error("Enter finite non-negative values up to 1 billion.");
  }

  if (!Number.isInteger(x.baseline) || x.baseline < 1)
    throw new Error("Baseline orders must be a positive whole number.");

  if (x.revenue <= 0)
    throw new Error("Net revenue per order must be positive.");

  if (x.pessimistic > x.base || x.base > x.optimistic || x.optimistic > 1000)
    throw new Error("Growth must be ordered pessimistic ≤ base ≤ optimistic, within 0–1000%.");

  const contribution = x.revenue - x.variableCost;
  const spend = x.marketing + x.implementation;

  const breakEven = contribution > 0
    ? Math.ceil(spend / contribution)
    : null;

  const scenarios = (
    ["pessimistic","base","optimistic"] as const
  ).map(name=>{
    const growth=x[name];
    const orders=x.baseline*growth/100;
    const revenue=orders*x.revenue;
    const variableCost=orders*x.variableCost;
    const grossContribution=orders*contribution;
    const profit=grossContribution-spend;

    return {
      name,
      growth,
      orders,
      revenue,
      variableCost,
      grossContribution,
      profit,
      roi:spend>0?100*profit/spend:null,
      incrementalRevenueToMarketing:
        x.marketing>0?revenue/x.marketing:null
    };
  });

  return {
    contribution,
    spend,
    breakEven,
    breakEvenGrowth:
      breakEven===null?null:100*breakEven/x.baseline,
    scenarios
  };
}
