import AgentsClient from "./agents-client";
import RecordedAgent from "../demo/agents/recorded-agent";

export default function AgentsPage() {
  return process.env.NODE_ENV === "production"
    ? <RecordedAgent/>
    : <AgentsClient/>;
}
