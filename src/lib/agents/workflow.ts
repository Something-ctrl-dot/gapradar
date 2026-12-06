import { StateGraph, START, END, Annotation } from "@langchain/langgraph";
import { AnalystOutput, StrategistOutput } from "./types";
import { buildTrustedAgentInput, validateAnalystOutput, validateStrategistOutput } from "./validation";
import { Ledger } from "../ai/ledger";
import { AICache } from "../ai/cache";
import { supabase } from "../supabase";
import { getAnalystPrompt, getStrategistPrompt } from "./prompts";

const AgentStateAnnotation = Annotation.Root({
  runId: Annotation<string>(),
  gapReportId: Annotation<string>(),
  theme: Annotation<string>(),
  analystOutput: Annotation<AnalystOutput | null>(),
  strategistOutput: Annotation<StrategistOutput | null>(),
  error: Annotation<string | null>(),
  stage: Annotation<"start" | "analyst" | "strategist" | "done" | "failed">(),
  inputFingerprint: Annotation<string>(),
});

async function callAI(prompt: string) {
  const provider = process.env.AI_PROVIDER || "gemini";
  if (provider === "groq") {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
        temperature: 0.1,
        max_tokens: 4000 // Increased to prevent JSON truncation
      })
    });
    if (!res.ok) throw new Error(`Groq Error: ${await res.text()}`);
    const data = await res.json();
    return JSON.parse(data.choices[0].message.content);
  } else {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"}:generateContent?key=${process.env.GEMINI_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { response_mime_type: "application/json", temperature: 0.1, maxOutputTokens: 4000 }
      })
    });
    if (!res.ok) throw new Error(`Gemini Error: ${await res.text()}`);
    const data = await res.json();
    return JSON.parse(data.candidates[0].content.parts[0].text);
  }
}

export async function runAgentWorkflow(gapReportId: string, theme: string) {
  if (!supabase) throw new Error("Database missing");

  const input = await buildTrustedAgentInput(gapReportId, theme);
  
  // Bump version to v2.1 to bypass incomplete cached results
  const PROMPT_VERSION = "v2.1"; 
  const fingerprint = input.runId + '::' + theme + '::' + PROMPT_VERSION;

  const existing = await supabase.from('agent_runs').select('*').eq('input_fingerprint', fingerprint).single();
  
  if (existing.data?.status === 'done') return existing.data;
  
  if (existing.data?.status === 'running' && (Date.now() - new Date(existing.data.updated_at).getTime()) < 5 * 60 * 1000) {
    throw new Error("Workflow already running for this input. Please wait.");
  }

  const runId = existing.data?.id || crypto.randomUUID();
  const ledger = new Ledger();
  const cache = new AICache();
  const providerName = process.env.AI_PROVIDER || "gemini";
  const modelName = providerName === "groq" ? process.env.GROQ_MODEL || "openai/gpt-oss-20b" : process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

  await supabase.from('agent_runs').upsert({
    id: runId, gap_report_id: gapReportId, theme,
    status: 'running', input_fingerprint: fingerprint, stage: 'analyst',
    analyst_provider: providerName, analyst_model: modelName,
    strategist_provider: providerName, strategist_model: modelName,
    updated_at: new Date().toISOString()
  });

  const workflow = new StateGraph(AgentStateAnnotation)
    .addNode("analyst", async (state) => {
      if (state.analystOutput) return { stage: "strategist" };

      const prompt = getAnalystPrompt({
        theme, targetBrand: input.targetBrand, priority: "Low", 
        finalScore: input.finalScore, evidenceIds: input.evidenceIds
      });
      const cacheKey = cache.getKey(providerName, modelName, PROMPT_VERSION, "v1.0", prompt);
      
      const cached = await cache.get(cacheKey);
      if (cached) return { analystOutput: cached as AnalystOutput, stage: "strategist" };

      if (!ledger.canRequest()) throw new Error("Rate limit exceeded");
      ledger.recordRequest();
      
      const result = await callAI(prompt);
      const output = validateAnalystOutput(result, input.evidenceIds);
      
      await cache.set(cacheKey, output);
      if (!supabase) throw new Error("Database missing");
      await supabase.from('agent_runs').update({ stage: 'strategist', analyst_output: output, updated_at: new Date().toISOString() }).eq('id', state.runId);
      return { analystOutput: output, stage: "strategist" };
    })
    .addNode("strategist", async (state) => {
      if (state.strategistOutput) return { stage: "done" };

      const prompt = getStrategistPrompt({
        theme, targetBrand: input.targetBrand, priority: "Low", evidenceIds: input.evidenceIds
      }, JSON.stringify(state.analystOutput));

      const cacheKey = cache.getKey(providerName, modelName, PROMPT_VERSION, "v1.0", prompt);
      
      const cached = await cache.get(cacheKey);
      if (cached) return { strategistOutput: cached as StrategistOutput, stage: "done" };

      if (!ledger.canRequest()) throw new Error("Rate limit exceeded");
      ledger.recordRequest();

      const result = await callAI(prompt);
      const output = validateStrategistOutput(result, input.evidenceIds);

      await cache.set(cacheKey, output);
      if (!supabase) throw new Error("Database missing");
      await supabase.from('agent_runs').update({ stage: 'done', status: 'done', strategist_output: output, updated_at: new Date().toISOString() }).eq('id', state.runId);
      return { strategistOutput: output, stage: "done" };
    })
    .addEdge(START, "analyst")
    .addEdge("analyst", "strategist")
    .addEdge("strategist", END);

  const app = workflow.compile();
  
  const initialState = {
    runId, gapReportId, theme,
    analystOutput: (existing.data?.analyst_output as AnalystOutput) || null,
    strategistOutput: (existing.data?.strategist_output as StrategistOutput) || null,
    error: null, stage: existing.data?.stage || "start", inputFingerprint: fingerprint
  };

  return app.invoke(initialState);
}
