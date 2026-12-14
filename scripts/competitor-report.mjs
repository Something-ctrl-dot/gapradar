import { collectFixture, fixtureBatch } from "../src/lib/competitors/collection.ts";
import { detectCompetitorChanges } from "../src/lib/competitors/change-detection.ts";
import { baselineStrategicReport, buildStrategicActions, buildStrategicReport } from "../src/lib/competitors/strategic-report.ts";

try {
  const args = process.argv.slice(2);
  if (args.length !== 1 || !["offline", "live"].includes(args[0])) throw new Error("Usage: offline|live");
  // Never accept a file, user prompt, customer data or a caller-supplied URL.
  const history = detectCompetitorChanges([collectFixture(fixtureBatch(1)), collectFixture(fixtureBatch(2))]);
  if (args[0] === "offline") {
    console.log(JSON.stringify(baselineStrategicReport(history), null, 2));
  } else {
    if (process.env.ENABLE_LIVE_AI !== "true" || !process.env.GROQ_API_KEY) throw new Error("Live AI is disabled or Groq is not configured");
    const model = process.env.GROQ_MODEL || "openai/gpt-oss-20b";
    if (!["openai/gpt-oss-20b", "openai/gpt-oss-120b"].includes(model)) throw new Error("Unsupported configured model");
    const candidates = buildStrategicActions(history);
    if (!candidates.length) throw new Error("No actions to prioritise");
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(30000),
      headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: [{ role: "system", content: "You are a marketing analyst prioritising a synthetic scenario. Return JSON only with orderedActionIds, an array containing every supplied candidate ID exactly once, most urgent first. Do not create actions, claims or other keys. Prioritise verification and economically cautious tests." }, { role: "user", content: JSON.stringify({ provenance: history.provenance, facts: history.events, candidates }) }], response_format: { type: "json_object" }, reasoning_effort: "low", max_completion_tokens: 1500, temperature: 0.1 }),
    });
    if (!res.ok) throw new Error(`Provider request failed (HTTP ${res.status})`);
    const result = await res.json();
    const choice = result.choices?.[0];
    if (choice?.finish_reason !== "stop" || typeof choice.message?.content !== "string") throw new Error("Incomplete provider output");
    const report = buildStrategicReport(history, JSON.parse(choice.message.content), { method: "ai_prioritised", provider: "groq", model, aiCalls: 1 });
    console.log(JSON.stringify(report, null, 2));
  }
} catch {
  // Never print keys, provider body, raw model output or stack traces.
  console.error("Competitor report failed. Check command, live-AI flag, configured Groq model/key, quota or output validation. No validated report was produced.");
  process.exitCode = 1;
}
