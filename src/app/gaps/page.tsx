import GapsClient from "./gaps-client";

export default function GapsPage() {
  return (
    <GapsClient
      recorded={process.env.NODE_ENV === "production"}
    />
  );
}
