import RagClient from "./rag-client";
import EvidenceClient from "../demo/rag/evidence-client";

export default function RagPage() {
  return process.env.NODE_ENV === "production"
    ? <EvidenceClient/>
    : <RagClient/>;
}
