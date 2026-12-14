import { homedir } from "node:os";
import { join } from "node:path";
import { collectFixture, fixtureBatch } from "../src/lib/competitors/collection.ts";
import { saveFixtureRun, readFixtureHistory } from "../src/lib/competitors/local-history.ts";

const directory = join(homedir(), ".gapradar-competitor-watch", "fixtures");
const [command, version, ...rest] = process.argv.slice(2);
try {
  if (command === "collect" && ["1", "2"].includes(version) && rest.length === 0) {
    const run = collectFixture(fixtureBatch(Number(version)));
    const result = await saveFixtureRun(directory, run);
    console.log(JSON.stringify({ provenance: run.provenance, result, runId: run.runId, prices: run.prices.length, documents: run.documents.length, networkCalls: 0 }, null, 2));
  } else if (command === "status" && version === undefined) {
    const runs = await readFixtureHistory(directory);
    console.log(JSON.stringify({ provenance: "SYNTHETIC_TEST_DATA", runs: runs.length, prices: runs.reduce((n,r) => n+r.prices.length,0), documents: runs.reduce((n,r) => n+r.documents.length,0), runIds: runs.map(r => r.runId), networkCalls: 0 }, null, 2));
  } else { throw new Error("Usage: competitor-collect.mjs collect 1|2 OR status"); }
} catch (error) { console.error(error instanceof Error ? error.message : "Collection failed"); process.exitCode = 1; }
