const [runId, decision, ...reasonParts] =
  process.argv.slice(2);

if (!runId || !["approved", "rejected"].includes(decision)) {
  console.error(
    "Usage: node scripts/approve-run.mjs RUN_ID approved|rejected REASON"
  );
  process.exit(1);
}

const response = await fetch(
  "http://localhost:3000/api/agents/approve",
  {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      runId,
      decision,
      reason: reasonParts.join(" ")
    })
  }
);

console.log("HTTP", response.status);
console.log(await response.text());

if (!response.ok) process.exitCode = 1;
