import type { Metadata } from "next";
import PublicHome from "./public-home";

export const metadata: Metadata = {
  title: "GapRadar | Marketing Intelligence Demo",
  description: "Explore recorded synthetic customer feedback, competitor comparisons and evidence-linked marketing hypotheses.",
  openGraph: {
    title: "GapRadar | Marketing Intelligence Demo",
    description: "Explore recorded synthetic customer feedback, competitor comparisons and evidence-linked marketing hypotheses.",
    type: "website",
  },
};

export default function DemoPage() {
  return <PublicHome preview={process.env.NODE_ENV !== "production"}/>;
}
