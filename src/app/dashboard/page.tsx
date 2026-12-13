import type { Metadata } from "next";
import DashboardClient from "./dashboard-client";
import { RecordedDashboardSummary } from "../demo/recorded-summaries";

export const metadata: Metadata = {
  title: "Customer Intelligence Dashboard | GapRadar",
  description: "Compare customer feedback, unmet needs and classification coverage across three fictional Indian healthy snack brands in a recorded synthetic dataset.",
  openGraph: { title: "Customer Intelligence Dashboard | GapRadar", description: "Compare customer feedback, unmet needs and classification coverage across three fictional Indian healthy snack brands in a recorded synthetic dataset.", type: "website" },
};

export default function DashboardPage() {
  const recorded = process.env.NODE_ENV === "production";
  return <DashboardClient recorded={recorded} recordedSummary={recorded ? <RecordedDashboardSummary /> : undefined} />;
}
