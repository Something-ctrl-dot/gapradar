import { JoinedReview } from "./types";

export function filterData(data: JoinedReview[], filters: Partial<import("./types").Filters>) {
  return data.filter(r => {
    if (filters.brand && filters.brand !== "All" && r.brand !== filters.brand) return false;
    if (filters.language && filters.language !== "All" && r.language !== filters.language) return false;
    if (filters.sentiment && filters.sentiment !== "All" && r.classification?.sentiment !== filters.sentiment) return false;
    if (filters.type && filters.type !== "All" && r.classification?.type !== filters.type) return false;
    if (filters.theme && filters.theme !== "All" && r.classification?.theme !== filters.theme) return false;
    if (filters.severity && filters.severity !== "All" && r.classification?.severity !== filters.severity) return false;
    return true;
  });
}

export function calculateKPIs(data: JoinedReview[]) {
  const total = data.length;
  const classified = data.filter(r => r.classification).length;
  const coverage = total > 0 ? (classified / total) * 100 : null;
  
  const avgRating = total > 0 ? data.reduce((sum, r) => sum + r.rating, 0) / total : null;
  
  const posCount = data.filter(r => r.classification?.sentiment === "positive").length;
  const negCount = data.filter(r => r.classification?.sentiment === "negative").length;
  const compCount = data.filter(r => r.classification?.type === "complaint").length;
  const unmetCount = data.filter(r => r.classification?.type === "complaint" || r.classification?.type === "wish").length;

  return {
    total,
    classified,
    coverage,
    avgRating,
    posPercent: classified > 0 ? (posCount / classified) * 100 : null,
    negPercent: classified > 0 ? (negCount / classified) * 100 : null,
    compPercent: classified > 0 ? (compCount / classified) * 100 : null,
    unmetSignals: unmetCount
  };
}

export function getBrandComparison(data: JoinedReview[]) {
  const brands = Array.from(new Set(data.map(r => r.brand))).sort();
  
  return brands.map(brand => {
    const brandData = data.filter(r => r.brand === brand);
    const classifiedData = brandData.filter(r => r.classification);
    const total = brandData.length;
    const classified = classifiedData.length;
    
    const avgRating = total > 0 ? brandData.reduce((sum, r) => sum + r.rating, 0) / total : null;
    
    const posCount = classifiedData.filter(r => r.classification?.sentiment === "positive").length;
    const negCount = classifiedData.filter(r => r.classification?.sentiment === "negative").length;
    const compCount = classifiedData.filter(r => r.classification?.type === "complaint").length;
    const wishCount = classifiedData.filter(r => r.classification?.type === "wish").length;
    
    const unmetThemes: Record<string, number> = {};
    classifiedData.filter(r => r.classification?.type === "complaint" || r.classification?.type === "wish")
      .forEach(r => {
        const t = r.classification!.theme;
        unmetThemes[t] = (unmetThemes[t] || 0) + 1;
      });
      
    const topComplaintTheme = Object.entries(unmetThemes).sort((a, b) => b[1] - a[1])[0]?.[0] || "N/A";

    return {
      brand,
      total,
      classified,
      coverage: total > 0 ? (classified / total) * 100 : null,
      avgRating,
      posPercent: classified > 0 ? (posCount / classified) * 100 : null,
      negPercent: classified > 0 ? (negCount / classified) * 100 : null,
      compPercent: classified > 0 ? (compCount / classified) * 100 : null,
      wishPercent: classified > 0 ? (wishCount / classified) * 100 : null,
      unmetSignals: compCount + wishCount,
      topComplaintTheme
    };
  });
}

export function getSentimentDistribution(data: JoinedReview[]) {
  const brands = Array.from(new Set(data.map(r => r.brand))).sort();
  
  return brands.map(brand => {
    const brandData = data.filter(r => r.brand === brand && r.classification);
    const total = brandData.length;
    if (total === 0) return { brand, positive: 0, neutral: 0, negative: 0, mixed: 0 }; // Chart fallback
    
    return {
      brand,
      positive: (brandData.filter(r => r.classification?.sentiment === "positive").length / total) * 100,
      neutral: (brandData.filter(r => r.classification?.sentiment === "neutral").length / total) * 100,
      negative: (brandData.filter(r => r.classification?.sentiment === "negative").length / total) * 100,
      mixed: (brandData.filter(r => r.classification?.sentiment === "mixed").length / total) * 100,
    };
  });
}

export function getThemeDistribution(data: JoinedReview[]) {
  const themes: Record<string, number> = {};
  data.filter(r => r.classification?.type === "complaint" || r.classification?.type === "wish")
    .forEach(r => {
      const t = r.classification!.theme;
      themes[t] = (themes[t] || 0) + 1;
    });
  return Object.entries(themes).map(([theme, count]) => ({ theme, count })).sort((a, b) => b.count - a.count);
}

export function getTypeDistribution(data: JoinedReview[]) {
  const types = ["complaint", "praise", "wish", "question"];
  return types.map(type => ({
    type,
    count: data.filter(r => r.classification?.type === type).length
  }));
}

export function getSeverityDistribution(data: JoinedReview[]) {
  const severities = ["mild", "moderate", "severe"];
  return severities.map(sev => ({
    severity: sev,
    count: data.filter(r => r.classification?.severity === sev).length
  }));
}

export function getMarketingInsights(data: JoinedReview[]) {
  const classified = data.filter(r => r.classification);
  if (classified.length === 0) return { complaintTheme: "N/A", wishTheme: "N/A", highestComplaintBrand: "N/A" };

  const complaints = classified.filter(r => r.classification?.type === "complaint");
  const complaintThemes: Record<string, number> = {};
  complaints.forEach(r => { complaintThemes[r.classification!.theme] = (complaintThemes[r.classification!.theme] || 0) + 1; });
  const topComplaint = Object.entries(complaintThemes).sort((a, b) => b[1] - a[1])[0]?.[0] || "N/A";

  const wishes = classified.filter(r => r.classification?.type === "wish");
  const wishThemes: Record<string, number> = {};
  wishes.forEach(r => { wishThemes[r.classification!.theme] = (wishThemes[r.classification!.theme] || 0) + 1; });
  const topWish = Object.entries(wishThemes).sort((a, b) => b[1] - a[1])[0]?.[0] || "N/A";

  const brandStats = getBrandComparison(classified).filter(b => b.classified >= 10);
  if (brandStats.length === 0) return { complaintTheme: topComplaint, wishTheme: topWish, highestComplaintBrand: "Insufficient evidence" };

  const maxCompRate = Math.max(...brandStats.map(b => b.compPercent || 0));
  const topBrands = brandStats.filter(b => (b.compPercent || 0) === maxCompRate).map(b => b.brand);

  const topBrandText = topBrands.length > 1 
    ? `Tie: ${topBrands.join(" & ")}` 
    : topBrands[0];

  return { complaintTheme: topComplaint, wishTheme: topWish, highestComplaintBrand: topBrandText };
}
