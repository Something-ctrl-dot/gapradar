import { createClient } from "@supabase/supabase-js";

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY);
const GEMINI_KEY = process.env.GEMINI_API_KEY;
const GROQ_KEY = process.env.GROQ_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const GROQ_MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-20b";
const MAX_REQUESTS_PER_MIN = parseInt(process.env.AI_MAX_REQUESTS_PER_MINUTE || "2", 10);

const SYSTEM_PROMPT = `You are an AI classifying customer reviews for GapRadar.
Analyze the provided review text and output a JSON array matching this schema:
{
  "review_id": "string",
  "sentiment": "positive" | "neutral" | "negative" | "mixed",
  "type": "complaint" | "praise" | "wish" | "question",
  "theme": "taste" | "price" | "quantity" | "packaging" | "freshness" | "nutrition" | "ingredients" | "availability" | "texture" | "convenience" | "other",
  "severity": "mild" | "moderate" | "severe" | null,
  "confidence": number (0 to 1),
  "evidence_quote": "exact substring from the review",
  "rationale": "short explanation in English"
}
Rules:
- Severity is null unless the type is "complaint" or "wish".
- evidence_quote MUST be an exact substring of the original review text.
- Do not translate the review. It may be in English, Hindi, or Hinglish.
- Return ONLY valid JSON, no markdown formatting.`;

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function callGemini(prompt) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: { text: SYSTEM_PROMPT } },
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { response_mime_type: "application/json", temperature: 0.1 }
    })
  });
  if (!res.ok) throw new Error(`Gemini Error ${res.status}`);
  const data = await res.json();
  return JSON.parse(data.candidates[0].content.parts[0].text);
}

async function callGroq(prompt) {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${GROQ_KEY}` },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: prompt }
      ],
      response_format: { type: "json_object" },
      temperature: 0.1
    })
  });
  if (!res.ok) throw new Error(`Groq Error ${res.status}`);
  const data = await res.json();
  const text = data.choices[0].message.content;
  const parsed = JSON.parse(text);
  return Array.isArray(parsed) ? parsed : (parsed.reviews || parsed.results || [parsed]);
}

async function run() {
  console.log("Fetching existing run...");
  const { data: runs } = await supabase.from('analysis_runs').select('*').order('created_at', { ascending: false }).limit(1);
  if (!runs || runs.length === 0) return console.log("No existing runs found.");
  const run = runs[0];

  console.log("Fetching reviews and classifications...");
  const { data: reviews } = await supabase.from('reviews').select('*').limit(180);
  const { data: classes } = await supabase.from('classifications').select('*').eq('run_id', run.id);

  const classMap = new Set(classes.map(c => c.review_id));
  const unclassified = reviews.filter(r => !classMap.has(r.review_id));

  console.log(`Found ${unclassified.length} unclassified reviews to process.`);
  if (unclassified.length === 0) return console.log("All reviews already classified!");

  const BATCH_SIZE = 5;
  const delayMs = Math.ceil((60 * 1000) / MAX_REQUESTS_PER_MIN);

  for (let i = 0; i < unclassified.length; i += BATCH_SIZE) {
    const batch = unclassified.slice(i, i + BATCH_SIZE);
    const prompt = JSON.stringify(batch.map(r => ({ review_id: r.review_id, language: r.language, text: r.review_text })));

    console.log(`Processing batch ${i / BATCH_SIZE + 1} of ${Math.ceil(unclassified.length / BATCH_SIZE)}...`);
    
    let parsedResults = null;
    let providerUsed = "";

    try {
      console.log("  -> Trying Gemini...");
      parsedResults = await callGemini(prompt);
      providerUsed = "gemini";
    } catch (geminiErr) {
      console.log(`  -> Gemini failed (${geminiErr.message}). Falling back to Groq...`);
      try {
        parsedResults = await callGroq(prompt);
        providerUsed = "groq";
      } catch (groqErr) {
        console.error(`  -> Both providers failed. Groq error: ${groqErr.message}`);
        await sleep(delayMs);
        continue;
      }
    }

    try {
      const modelUsed = providerUsed === "gemini" ? GEMINI_MODEL : GROQ_MODEL;

      const inserts = parsedResults.map(p => ({
        review_id: p.review_id,
        run_id: run.id,
        sentiment: p.sentiment,
        type: p.type,
        theme: p.theme,
        severity: p.severity,
        confidence: p.confidence,
        evidence_quote: p.evidence_quote,
        rationale: p.rationale,
        provider: providerUsed,
        model: modelUsed
      }));

      const { error } = await supabase.from('classifications').insert(inserts);
      if (error) throw error;

      console.log(`  -> Batch saved successfully using ${providerUsed}.`);
      
      // Update run progress
      await supabase.from('analysis_runs').update({
        status: 'completed',
        completed_reviews: run.completed_reviews + i + batch.length
      }).eq('id', run.id);

    } catch (err) {
      console.error(`  -> Failed to save to database:`, err.message);
    }

    if (i + BATCH_SIZE < unclassified.length) {
      await sleep(delayMs);
    }
  }

  console.log("Analysis complete!");
}

run();
