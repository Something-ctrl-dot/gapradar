import AccuracyClient from "./local-client";
import LocalOnly from "../demo/local-only";

export default function Page() {
  if (process.env.NODE_ENV === "production") {
    return (
      <LocalOnly
        title="AI Accuracy"
        description="The public demonstration does not publish an independent AI accuracy score."
      />
    );
  }

  return <AccuracyClient/>;
}
