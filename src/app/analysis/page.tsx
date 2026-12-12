import AnalysisClient from "./local-client";
import LocalOnly from "../demo/local-only";

export default function Page() {
  if (process.env.NODE_ENV === "production") {
    return (
      <LocalOnly
        title="Live AI Analysis"
        description="Live classification is restricted to local execution."
      />
    );
  }

  return <AnalysisClient/>;
}
