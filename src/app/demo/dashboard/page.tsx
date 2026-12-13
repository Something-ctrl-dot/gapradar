import type { Metadata } from "next";
import DashboardClient from "../../dashboard/dashboard-client";
import { RecordedDashboardSummary } from "../recorded-summaries";

export const metadata: Metadata = {
  title: "Customer Intelligence Dashboard | GapRadar",
  description: "Compare customer feedback, unmet needs and classification coverage across three fictional Indian healthy snack brands in a recorded synthetic dataset.",
  openGraph: { title: "Customer Intelligence Dashboard | GapRadar", description: "Compare customer feedback, unmet needs and classification coverage across three fictional Indian healthy snack brands in a recorded synthetic dataset.", type: "website" },
};

export default function PublicDashboardPreview() {
  return <DashboardClient recorded recordedSummary={<RecordedDashboardSummary />} />;
}
