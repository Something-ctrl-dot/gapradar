export type Mode = "local" | "public" | "preview";

export type Module = {
  label: string;
  href: string;
  description: string;
  localOnly?: boolean;
};

export const groups: {
  title: string;
  modules: Module[];
}[] = [
  {
    title: "Data preparation",
    modules: [
      {
        label: "Upload Reviews",
        href: "/upload",
        description: "Validate, clean and export synthetic review CSV files."
      }
    ]
  },
  {
    title: "Customer intelligence",
    modules: [
      {
        label: "Dashboard",
        href: "/dashboard",
        description: "Compare brands, sentiment, customer needs and supporting evidence."
      },
      {
        label: "Survey Research",
        href: "/research",
        description: "Explore offline-calculated synthetic survey analytics and transparent response counts."
      },
      {
        label: "Competitor Watch",
        href: "/competitors",
        description: "Compare synthetic historical prices, offers and product information."
      },
      {
        label: "Gap Finder",
        href: "/gaps",
        description: "Compare evidence-only opportunity scores and assess business feasibility before ranking."
      },
      {
        label: "Evidence Explorer",
        href: "/rag",
        description: "Inspect source-linked recorded searches and perform new keyword searches."
      }
    ]
  },
  {
    title: "Strategy development",
    modules: [
      {
        label: "AI Agents",
        href: "/agents",
        description: "Review recorded marketing proposals, AI strategy reviews and human approval safeguards."
      },
      {
        label: "Customer Personas",
        href: "/personas",
        description: "Develop evidence-linked customer hypotheses."
      }
    ]
  },
  {
    title: "Marketing planning",
    modules: [
      {
        label: "GEO Analyser",
        href: "/geo",
        description: "Compare brand visibility in supplied AI answers."
      },
      {
        label: "Marketing ROI",
        href: "/roi",
        description: "Model incremental contribution, break-even and campaign ROI."
      },
      {
        label: "Search Trends",
        href: "/trends",
        description: "Analyse search-interest CSV data."
      },
      {
        label: "Alternative Data",
        href: "/scout",
        description: "Register external evidence and research hypotheses."
      }
    ]
  },
  {
    title: "Research validation",
    modules: [
      {
        label: "Live AI Analysis",
        href: "/analysis",
        description: "Classify reviews using configured AI providers.",
        localOnly: true
      },
      {
        label: "Manual Labelling",
        href: "/labelling",
        description: "Build an independently labelled evaluation cohort.",
        localOnly: true
      },
      {
        label: "AI Accuracy",
        href: "/accuracy",
        description: "Evaluate saved predictions against human labels.",
        localOnly: true
      }
    ]
  }
];

const previewRoutes = new Set([
  "/", "/dashboard", "/gaps", "/agents", "/rag"
]);

export function moduleHref(href: string, mode: Mode) {
  if (mode === "preview" && previewRoutes.has(href)) {
    return href === "/" ? "/demo" : `/demo${href}`;
  }

  return href;
}

export function navigationGroups(mode: Mode) {
  return groups.map(g => ({
    title: g.title,
    modules: g.modules
      .filter(m => mode === "local" || !m.localOnly)
      .map(m => ({
        ...m,
        href: moduleHref(m.href, mode)
      }))
  })).filter(g => g.modules.length > 0);
}

export function canonicalPath(pathname: string) {
  if (pathname === "/demo") return "/";
  if (pathname.startsWith("/demo/")) {
    return pathname.slice(5);
  }
  return pathname;
}
