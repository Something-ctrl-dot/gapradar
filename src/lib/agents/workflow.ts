import { withProviderAttempt } from "../ai/request-lock";
import {
  AGENT_PROMPT_VERSION,
  getAgentFingerprint,
  groundPrompt
} from "./validation";
import { StateGraph, START, END, Annotation } from "@langchain/langgraph";
import { AnalystOutput, StrategistOutput, CriticOutput } from "./types";
import { buildTrustedAgentInput, validateAnalystOutput, validateStrategistOutput, validateCriticOutput } from "./validation";
import { checkStrategist, hasBlockingIssues } from "./guardrails";
import { Ledger } from "../ai/ledger";
import { AICache } from "../ai/cache";
import { supabase } from "../supabase";
import { getAnalystPrompt, getStrategistPrompt, getCriticPrompt } from "./prompts";

const PROMPT_VERSION = AGENT_PROMPT_VERSION;

const StateAnnotation = Annotation.Root({
  runId: Annotation<string>(),
  lockToken: Annotation<string>(),
  gapReportId: Annotation<string>(),
  theme: Annotation<string>(),
  analystOutput: Annotation<AnalystOutput | null>(),
  originalStrategistOutput: Annotation<StrategistOutput | null>(),
  revisedStrategistOutput: Annotation<StrategistOutput | null>(),
  critic1Output: Annotation<CriticOutput | null>(),
  critic2Output: Annotation<CriticOutput | null>(),
  revisionCount: Annotation<number>(),
  approvalStatus: Annotation<string>(),
  stage: Annotation<string>(),
  inputFingerprint: Annotation<string>(),
});

async function callAIOnce(prompt: string): Promise<unknown> {
  const provider = process.env.AI_PROVIDER || "groq";
  const systemPrefix = "Return ONLY valid JSON. No markdown fences, no explanation, no commentary. Start your response with { and end with }.";

  if (provider === "groq") {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(30000),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
        messages: [{ role: "system", content: systemPrefix }, { role: "user", content: prompt }],
        temperature: 0.1,
        max_tokens: 4000,
      }),
    });
    if (!res.ok) throw new Error(`Groq Error: ${await res.text()}`);
    const data = await res.json();
    if (data.choices[0].finish_reason === "length") throw new Error("truncated_output");
    return cleanJson(data.choices[0].message.content.trim());
  }

  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"}:generateContent?key=${process.env.GEMINI_API_KEY}`, {
    method: "POST",
      signal: AbortSignal.timeout(30000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { response_mime_type: "application/json", temperature: 0.1, maxOutputTokens: 4000 },
    }),
  });
  if (!res.ok) throw new Error(`Gemini Error: ${await res.text()}`);
  const data = await res.json();
  return cleanJson(data.candidates[0].content.parts[0].text);
}

function cleanJson(raw: string): unknown {
  let text = raw.trim();
  if (text.startsWith("```")) text = text.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");
  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1) throw new Error(`No JSON object found. Raw: ${raw.substring(0, 200)}`);
  return JSON.parse(text.substring(firstBrace, lastBrace + 1));
}

async function callAI(prompt: string): Promise<unknown> {
  let lastErr: Error | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await callAIOnce(prompt);
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
      const msg = lastErr.message;
      if (msg.includes("json_validate_failed") || msg.includes("truncated_output") || msg.includes("Expected ',' or ']'") || msg.includes("Unexpected end of JSON")) {
        await new Promise(r => setTimeout(r, 3000));
        continue;
      }
      if (msg.includes("rate_limit_exceeded")) {
        const match = msg.match(/try again in ([0-9.]+)s/);
        const waitMs = match ? Math.ceil(parseFloat(match[1]) * 1000) + 500 : 5000;
        await new Promise(r => setTimeout(r, waitMs));
        continue;
      }
      throw lastErr;
    }
  }
  throw lastErr!;
}

export async function runAgentWorkflow(gapReportId: string, theme: string) {
  if (!supabase) throw new Error("Database missing");

  const input = await buildTrustedAgentInput(gapReportId, theme);
  const fingerprint = getAgentFingerprint(input);

  let runId = crypto.randomUUID();
  let lockToken = crypto.randomUUID();
  let existingRun: Record<string, unknown> | null = null;

  const { error: insertErr } = await supabase.from('agent_runs').insert({
    id: runId, gap_report_id: gapReportId, theme,
    status: 'running', input_fingerprint: fingerprint, stage: 'analyst',
    lock_token: lockToken, updated_at: new Date().toISOString()
  });

  if (insertErr) {
    if (insertErr.code !== '23505') throw insertErr;
    // Unique constraint hit → row exists.
    const { data: existing } = await supabase.from('agent_runs').select('*').eq('input_fingerprint', fingerprint).single();
    if (!existing) throw new Error("Concurrent insert failed but row not found.");
    existingRun = existing as Record<string, unknown>;

    if (existingRun.status === 'done' || existingRun.approval_status === 'approved' || existingRun.approval_status === 'rejected') {
      return existingRun;
    }

    if (existingRun.status === 'running') {
      const ageMs = Date.now() - new Date(String(existingRun.updated_at)).getTime();
      if (ageMs < 5 * 60 * 1000) throw new Error("Workflow already running. Please wait.");
      
      // Atomic Compare-and-Set for stale lock
      const staleToken = existingRun.lock_token as string;
      const newToken = crypto.randomUUID();
      const { data: reclaimed, error: reclaimErr } = await supabase.from('agent_runs')
        .update({ lock_token: newToken, updated_at: new Date().toISOString() })
        .eq('id', existingRun.id as string)
        .eq('lock_token', staleToken)
        .select();

      if (reclaimErr) throw reclaimErr;
      if (!reclaimed || reclaimed.length === 0) throw new Error("Failed to reclaim stale lock: another worker acquired it.");
      
      runId = existingRun.id as string;
      lockToken = newToken;
    } else {
      runId = existingRun.id as string;
      lockToken = existingRun.lock_token as string;
    }
  }

  const ledger = new Ledger();
  const cache = new AICache();
  const providerName = process.env.AI_PROVIDER || "groq";
  const modelName = providerName === "groq" ? process.env.GROQ_MODEL || "openai/gpt-oss-20b" : process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

  const workflow = new StateGraph(StateAnnotation)
    .addNode("analyst", async (state) => {
      if (state.analystOutput) return { stage: "strategist" };
      const prompt = groundPrompt(getAnalystPrompt({ theme, targetBrand: input.targetBrand, priority: input.priority, finalScore: input.finalScore, evidenceIds: input.evidenceIds, competitorCounts: input.competitorCounts }), input);
      const key = cache.getKey(providerName, modelName, PROMPT_VERSION, "v3.2", prompt);
      const cached = await cache.get(key);
      
      let output: AnalystOutput;
      let currentProvider = providerName;
      if (cached) {
        output = cached as AnalystOutput;
        currentProvider = "cache";
      } else {
        const result = await withProviderAttempt(
          ledger, () => callAI(prompt)
        );
        output = validateAnalystOutput(result, input.evidenceIds);
        await cache.set(key, output, {
          provider: providerName,
          model: modelName
        });
      }
      
      if (!supabase) throw new Error("Database missing");
      const { data: updated, error: upErr } = await supabase.from('agent_runs').update({ stage: 'strategist', analyst_output: output, analyst_provider: providerName,
      analyst_model: modelName,
      analyst_cached: currentProvider === "cache", updated_at: new Date().toISOString() }).eq('id', state.runId).eq('lock_token', state.lockToken).select();
      if (upErr || !updated || updated.length === 0) throw new Error("Fencing check failed: lock lost.");
      
      return { analystOutput: output, stage: "strategist" };
    })
    .addNode("strategist", async (state) => {
      if (state.originalStrategistOutput) return { stage: "critic1" };
      const prompt = groundPrompt(getStrategistPrompt({ theme, targetBrand: input.targetBrand, priority: input.priority, evidenceIds: input.evidenceIds }, JSON.stringify(state.analystOutput)), input);
      const key = cache.getKey(providerName, modelName, PROMPT_VERSION, "v3.2", prompt);
      const cached = await cache.get(key);
      
      let output: StrategistOutput;
      let currentProvider = providerName;
      if (cached) {
        output = cached as StrategistOutput;
        currentProvider = "cache";
      } else {
        const result = await withProviderAttempt(
          ledger, () => callAI(prompt)
        );
        output = validateStrategistOutput(result, input.evidenceIds);
        await cache.set(key, output, {
          provider: providerName,
          model: modelName
        });
      }

      if (!supabase) throw new Error("Database missing");
      const { data: updated, error: upErr } = await supabase.from('agent_runs').update({ stage: 'critic1', original_strategist_output: output, strategist_provider: providerName,
      strategist_model: modelName,
      strategist_cached: currentProvider === "cache", updated_at: new Date().toISOString() }).eq('id', state.runId).eq('lock_token', state.lockToken).select();
      if (upErr || !updated || updated.length === 0) throw new Error("Fencing check failed: lock lost.");
      
      return { originalStrategistOutput: output, stage: "critic1" };
    })
    .addNode("critic1", async (state) => {
      if (state.critic1Output) return { stage: state.critic1Output.overall_verdict === 'pass' ? 'awaiting_approval' : 'strategist_revision' };
      const prompt = groundPrompt(getCriticPrompt({ theme, targetBrand: input.targetBrand, finalScore: input.finalScore, priority: input.priority, evidenceIds: input.evidenceIds }, JSON.stringify(state.analystOutput), JSON.stringify(state.originalStrategistOutput)), input);
      const key = cache.getKey(providerName, modelName, PROMPT_VERSION, "v3.2", prompt);
      const cached = await cache.get(key);
      
      let output: CriticOutput;
      if (cached) {
        output = cached as CriticOutput;
      } else {
        const result = await withProviderAttempt(
          ledger, () => callAI(prompt)
        );
        output = validateCriticOutput(result, input.evidenceIds);
        await cache.set(key, output, {
          provider: providerName,
          model: modelName
        });
      }
      
      const deterministic = checkStrategist(state.originalStrategistOutput!, input.evidenceIds);
      const nextStage = hasBlockingIssues(deterministic) ? 'blocked' : (output.overall_verdict === 'pass' ? 'awaiting_approval' : (output.overall_verdict === 'reject' ? 'blocked' : 'strategist_revision'));
      
      if (!supabase) throw new Error("Database missing");
      const { data: updated, error: upErr } = await supabase.from('agent_runs').update({ stage: nextStage, critic1_output: output,
      critic1_provider: providerName,
      critic1_model: modelName,
      critic1_cached: Boolean(cached), status: nextStage === 'blocked' ? 'blocked' : 'running', updated_at: new Date().toISOString() }).eq('id', state.runId).eq('lock_token', state.lockToken).select();
      if (upErr || !updated || updated.length === 0) throw new Error("Fencing check failed: lock lost.");
      
      return { critic1Output: output, stage: nextStage };
    })
    .addNode("strategist_revision", async (state) => {
      if (state.revisionCount >= 1) return { stage: "critic2" };
      const feedback = state.critic1Output?.required_revisions.join("\n") || "Revise to address issues.";
      const prompt = groundPrompt(getStrategistPrompt({ theme, targetBrand: input.targetBrand, priority: input.priority, evidenceIds: input.evidenceIds }, JSON.stringify(state.analystOutput), feedback), input);
      
      const result = await withProviderAttempt(
          ledger, () => callAI(prompt)
        );
      const output = validateStrategistOutput(result, input.evidenceIds);
      
      if (!supabase) throw new Error("Database missing");
      const { data: updated, error: upErr } = await supabase.from('agent_runs').update({ stage: 'critic2', revised_strategist_output: output,
      revised_strategist_provider: providerName,
      revised_strategist_model: modelName, revision_count: 1, updated_at: new Date().toISOString() }).eq('id', state.runId).eq('lock_token', state.lockToken).select();
      if (upErr || !updated || updated.length === 0) throw new Error("Fencing check failed: lock lost.");
      
      return { revisedStrategistOutput: output, revisionCount: 1, stage: "critic2" };
    })
    .addNode("critic2", async (state) => {
      if (state.critic2Output) return { stage: state.critic2Output.overall_verdict === 'pass' ? 'awaiting_approval' : 'blocked' };
      const prompt = groundPrompt(getCriticPrompt({ theme, targetBrand: input.targetBrand, finalScore: input.finalScore, priority: input.priority, evidenceIds: input.evidenceIds }, JSON.stringify(state.analystOutput), JSON.stringify(state.revisedStrategistOutput)), input);
      
      const result = await withProviderAttempt(
          ledger, () => callAI(prompt)
        );
      const output = validateCriticOutput(result, input.evidenceIds);
      
      const deterministic = checkStrategist(state.revisedStrategistOutput!, input.evidenceIds);
      const nextStage = (hasBlockingIssues(deterministic) || output.overall_verdict !== 'pass') ? 'blocked' : 'awaiting_approval';
      
      if (!supabase) throw new Error("Database missing");
      const { data: updated, error: upErr } = await supabase.from('agent_runs').update({ stage: nextStage, critic2_output: output,
      critic2_provider: providerName,
      critic2_model: modelName, status: nextStage === 'blocked' ? 'blocked' : 'done', approval_status: nextStage === 'blocked' ? 'blocked' : 'pending', updated_at: new Date().toISOString() }).eq('id', state.runId).eq('lock_token', state.lockToken).select();
      if (upErr || !updated || updated.length === 0) throw new Error("Fencing check failed: lock lost.");
      
      return { critic2Output: output, stage: nextStage };
    })
    .addNode("awaiting_approval", async (state) => {
      if (!supabase) throw new Error("Database missing");
      const { data: updated, error: upErr } = await supabase.from('agent_runs')
        .update({ stage: 'awaiting_approval', status: 'done', approval_status: 'pending', updated_at: new Date().toISOString() })
        .eq('id', state.runId).eq('lock_token', state.lockToken).select();
      if (upErr || !updated || updated.length === 0) throw new Error("Fencing check failed: lock lost.");
      return { stage: "awaiting_approval", approvalStatus: "pending" };
    })
    .addNode("blocked", async (state) => {
      if (!supabase) throw new Error("Database missing");
      const { data: updated, error: upErr } = await supabase.from('agent_runs')
        .update({ stage: 'blocked', status: 'blocked', approval_status: 'blocked', updated_at: new Date().toISOString() })
        .eq('id', state.runId).eq('lock_token', state.lockToken).select();
      if (upErr || !updated || updated.length === 0) throw new Error("Fencing check failed: lock lost.");
      return { stage: "blocked", approvalStatus: "blocked" };
    })
    .addEdge(START, "analyst")
    .addEdge("analyst", "strategist")
    .addEdge("strategist", "critic1")
    .addConditionalEdges("critic1", (state) => {
      if (state.stage === 'awaiting_approval') return "awaiting_approval";
      if (state.stage === 'strategist_revision') return "strategist_revision";
      return "blocked";
    }, { awaiting_approval: "awaiting_approval", strategist_revision: "strategist_revision", blocked: "blocked" })
    .addEdge("strategist_revision", "critic2")
    .addConditionalEdges("critic2", (state) => {
      if (state.stage === 'awaiting_approval') return "awaiting_approval";
      return "blocked";
    }, { awaiting_approval: "awaiting_approval", blocked: "blocked" })
    .addEdge("awaiting_approval", END)
    .addEdge("blocked", END);

  const app = workflow.compile();
  const initialState = {
    runId, lockToken, gapReportId, theme,
    analystOutput: (existingRun?.analyst_output as AnalystOutput) || null,
    originalStrategistOutput: (existingRun?.original_strategist_output as StrategistOutput) || null,
    revisedStrategistOutput: (existingRun?.revised_strategist_output as StrategistOutput) || null,
    critic1Output: (existingRun?.critic1_output as CriticOutput) || null,
    critic2Output: (existingRun?.critic2_output as CriticOutput) || null,
    revisionCount: (existingRun?.revision_count as number) || 0,
    approvalStatus: (existingRun?.approval_status as string) || "pending",
    stage: (existingRun?.stage as string) || "start",
    inputFingerprint: fingerprint,
  };

  return app.invoke(initialState);
}
