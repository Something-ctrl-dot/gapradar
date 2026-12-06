import { createClient } from "@supabase/supabase-js";
import { Ledger } from "../src/lib/ai/ledger.js";
import { CLASSIFICATION_SCHEMA } from "../src/lib/ai/schema.js";

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);
const MAX_REQUESTS_PER_MIN = parseInt(process.env.AI_MAX_REQUESTS_PER_MINUTE || "2", 10);
const ledger = new Ledger();

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function callAI(prompt) {
  const provider = process.env.AI_PROVIDER || "gemini";
  if (provider === "groq") {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
        temperature: 0.1
      })
    });
    if (!res.ok) throw new Error(`Groq Error: ${await res.text()}`);
    const data = await res.json();
    return JSON.parse(data.choices[0].message.content);
  }
  throw new Error("Please set AI_PROVIDER=groq");
}

async function run() {
  const { data: runs } = await supabase.from('analysis_runs').select('*').order('created_at', { ascending: false }).limit(1);
  const run = runs[0];
  const { data: reviews } = await supabase.from('reviews').select('*').limit(180);
  const { data: classes } = await supabase.from('classifications').select('*').eq('run_id', run.id);

  const classMap = new Set(classes.map(c => c.review_id));
  const unclassified = reviews.filter(r => !classMap.has(r.review_id));

  console.log(`Found ${unclassified.length} unclassified reviews.`);
  if (unclassified.length === 0) return console.log("All reviews classified!");

  const BATCH_SIZE = 5;
  const delayMs = Math.ceil((60 * 1000) / MAX_REQUESTS_PER_MIN);

  for (let i = 0; i < unclassified.length; i += BATCH_SIZE) {
    const batch = unclassified.slice(i, i + BATCH_SIZE);
    const prompt = `Classify these reviews. Output a JSON array of objects matching this schema: ${JSON.stringify(batch)}`;
    
    if (!ledger.canRequest()) throw new Error("Rate limit exceeded");
    ledger.recordRequest();

    try {
      const parsedResults = await callAI(prompt);
      const inserts = [];
      for (const raw of parsedResults) {
        const check = CLASSIFICATION_SCHEMA.safeParse(raw);
        if (!check.success) {
          console.error("Zod rejected output:", check.error.message);
          continue;
        }
        inserts.push({ ...check.data, run_id: run.id, provider: 'groq', model: 'openai/gpt-oss-20b' });
      }

      if (inserts.length > 0) {
        await supabase.from('classifications').insert(inserts);
      }
      console.log(`Saved batch ${i/BATCH_SIZE + 1}`);
    } catch (err) {
      console.error(`Batch failed:`, err.message);
    }
    await sleep(delayMs);
  }
  console.log("Analysis complete!");
}
run();
