import type { Metadata } from "next";
import GapsClient from "./gaps-client";
import { RecordedGapSummary } from "../demo/recorded-summaries";

export const metadata: Metadata = {
  title: "Marketing Gap Finder | GapRadar",
  description: "Explore evidence-only marketing opportunity scores, sample support and configurable evidence requirements using a recorded synthetic healthy snack dataset.",
  openGraph: { title: "Marketing Gap Finder | GapRadar", description: "Explore evidence-only marketing opportunity scores, sample support and configurable evidence requirements using a recorded synthetic healthy snack dataset.", type: "website" },
};

export default function GapsPage() {
  const recorded = process.env.NODE_ENV === "production";
  return <GapsClient recorded={recorded} recordedSummary={recorded ? <RecordedGapSummary /> : undefined} />;
}
