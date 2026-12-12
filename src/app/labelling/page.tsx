import LabellingClient from "./local-client";
import LocalOnly from "../demo/local-only";

export default function Page() {
  if (process.env.NODE_ENV === "production") {
    return (
      <LocalOnly
        title="Manual Labelling"
        description="Independent human evaluation is conducted in the local workspace."
      />
    );
  }

  return <LabellingClient/>;
}
