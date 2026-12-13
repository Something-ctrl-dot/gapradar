import type { Metadata } from "next";
import GapsClient from "../../gaps/gaps-client";
import { RecordedGapSummary } from "../recorded-summaries";

export const metadata: Metadata = {
  title: "Marketing Gap Finder | GapRadar",
  description: "Explore evidence-only marketing opportunity scores, sample support and configurable evidence requirements using a recorded synthetic healthy snack dataset.",
  openGraph: { title: "Marketing Gap Finder | GapRadar", description: "Explore evidence-only marketing opportunity scores, sample support and configurable evidence requirements using a recorded synthetic healthy snack dataset.", type: "website" },
};

export default function DemoGapsPage() {
  return <GapsClient recorded recordedSummary={<RecordedGapSummary />} />;
}
