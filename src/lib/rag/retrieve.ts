
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { ragRequestSchema, ragResultSchema } from "./contracts";

export const RAG_SAMPLE_RUN_ID =
  "ad944430-722d-48ec-8868-c57e9b4e58ac";

const execute = promisify(execFile);
let running = false;

export class RagBusyError extends Error {}

export async function retrieveReviews(request: unknown) {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
    throw new Error("Local retrieval only");
  }

  const input = ragRequestSchema.parse(request);

  if (running) {
    throw new RagBusyError("Another search is running");
  }

  running = true;

  try {
    const { stdout } = await execute(
      process.execPath,
      [
        path.join(process.cwd(), "scripts/rag-bootstrap.mjs"),
        "search-json",
        JSON.stringify(input)
      ],
      {
        cwd: process.cwd(),
        env: process.env,
        timeout: 90000,
        maxBuffer: 512 * 1024
      }
    );

    const line = stdout.split("\n").find(
      x => x.startsWith("RAG_RESULT:")
    );

    if (!line) throw new Error("Missing retrieval output");

    return ragResultSchema.parse(
      JSON.parse(line.slice("RAG_RESULT:".length))
    );
  } finally {
    running = false;
  }
}
