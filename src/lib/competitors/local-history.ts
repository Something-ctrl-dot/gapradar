import { mkdir, mkdtemp, writeFile, readFile, link, rm, readdir } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import type { CollectionRun } from "./collection";

function verify(run: CollectionRun): void {
  const { contentHash, ...payload } = run;
  if (run.provenance !== "SYNTHETIC_TEST_DATA" || run.schemaVersion !== 1 || run.status !== "completed" ||
      !/^fixture-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/.test(run.runId) ||
      run.runId !== `fixture-${run.observedAt.replace(/[:.]/g, "-")}` ||
      !Array.isArray(run.prices) || !Array.isArray(run.documents) ||
      [...run.prices, ...run.documents].some(o => o.provenance !== run.provenance || o.collectionMethod !== "synthetic_fixture" || o.sourceId !== "synthetic-fixture" || o.observedAt !== run.observedAt) ||
      contentHash !== createHash("sha256").update(JSON.stringify(payload)).digest("hex")) throw new Error("Invalid fixture run or integrity hash");
}

/** Append-only per run. An atomic hard link prevents partial files and overwrites. */
export async function saveFixtureRun(directory: string, run: CollectionRun): Promise<"created" | "already_exists"> {
  verify(run);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const target = join(directory, `${run.runId}.json`);
  const temp = await mkdtemp(join(directory, ".pending-"));
  try {
    const staged = join(temp, "run.json");
    await writeFile(staged, JSON.stringify(run, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    try { await link(staged, target); return "created"; }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      const old = JSON.parse(await readFile(target, "utf8")) as CollectionRun;
      verify(old);
      if (old.contentHash !== run.contentHash) throw new Error("Run identity conflict; historical record unchanged");
      return "already_exists";
    }
  } finally { await rm(temp, { recursive: true, force: true }); }
}

export async function readFixtureHistory(directory: string): Promise<CollectionRun[]> {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const files = (await readdir(directory)).filter(f => /^fixture-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z\.json$/.test(f)).sort();
  return Promise.all(files.map(async file => {
    const run = JSON.parse(await readFile(join(directory, file), "utf8")) as CollectionRun;
    verify(run);
    if (`${run.runId}.json` !== file) throw new Error("Run filename mismatch");
    return run;
  }));
}
