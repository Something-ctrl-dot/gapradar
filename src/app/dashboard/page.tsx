import DashboardClient from "./dashboard-client";

export default function DashboardPage() {
  return (
    <DashboardClient
      recorded={process.env.NODE_ENV === "production"}
    />
  );
}
