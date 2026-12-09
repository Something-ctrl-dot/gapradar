"use client";
import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { processCSV, ProcessedRecord } from "@/lib/csv-processor";
import { ClassificationResult, CLASSIFICATION_SCHEMA } from "@/lib/ai/schema";
import type { JoinedReview } from "@/lib/dashboard/types";

type SavedRun = {
  id: string;
  provider: string;
  model: string;
  status: string;
  total_reviews: number;
  completed_reviews: number;
  created_at: string;
  classifications?: ClassificationResult[];
};

export default function AnalysisPage() {
  const [cleanedData, setCleanedData] = useState<ProcessedRecord[]>([]);
  const [results, setResults] = useState<ClassificationResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [provider, setProvider] = useState<"gemini" | "groq">("gemini");
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [failedBatches, setFailedBatches] = useState<ProcessedRecord[][]>([]);
  const cancelRef = useRef(false);
  
  const [savedRuns, setSavedRuns] = useState<SavedRun[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<string>("");
  const [sourceTexts, setSourceTexts] = useState<Record<string,string>>({});
  const [sourceLoading, setSourceLoading] = useState(false);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const validCount = results.filter(r => CLASSIFICATION_SCHEMA.safeParse(r).success).length;

  useEffect(() => {
    fetch("/api/runs").then(res => res.json()).then(data => setSavedRuns(Array.isArray(data) ? data : []));
  }, []);

  const loadRun = async (runId: string) => {
    setSelectedRunId(runId);
    setSourceTexts({});
    setSourceError(null);
    setCleanedData([]);
    setFailedBatches([]);
    setResults([]);
    setProgress({ completed: 0, total: 0 });

    const run = savedRuns.find(r => r.id === runId);

    if (!run) return;

    setResults(run.classifications ?? []);
    setProgress({
      completed: run.completed_reviews,
      total: run.total_reviews
    });

    setSourceLoading(true);

    try {
      const res = await fetch(
        `/api/dashboard?runId=${encodeURIComponent(runId)}`,
        {
          cache: "no-store",
          referrerPolicy: "same-origin"
        }
      );

      const json = await res.json();

      if (!res.ok) {
        throw new Error(
          json.error || "Source retrieval failed"
        );
      }

      if (!Array.isArray(json.data)) {
        throw new Error("Invalid source response");
      }

      const texts = Object.fromEntries(
        (json.data as JoinedReview[])
          .filter(r =>
            typeof r.review_text === "string" &&
            r.review_text.trim().length > 0
          )
          .map(r => [r.review_id, r.review_text])
      );

      setSourceTexts(texts);

      const missing = (run.classifications ?? [])
        .filter(r => !texts[r.review_id]).length;

      if (missing > 0) {
        setSourceError(
          `${missing} classifications have missing source text`
        );
      }
    } catch (err) {
      setSourceError(
        err instanceof Error
          ? err.message
          : "Unable to retrieve source reviews"
      );
    } finally {
      setSourceLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = ev.target?.result as string;
        const res = processCSV(file, text);
        if (res.accepted.length === 0) throw new Error("No valid records found.");
        setSourceError(null);
        setCleanedData(res.accepted);
        setSourceTexts(Object.fromEntries(res.accepted.map(r=>[r.review_id,r.review_text])));
        setResults([]);
        setFailedBatches([]);
        setError(null);
        setSelectedRunId("");
      } catch (err: unknown) { 
        setError(err instanceof Error ? err.message : "Failed to process file"); 
      }
    };
    reader.readAsText(file, "UTF-8");
  };

  const processBatch = async (batch: ProcessedRecord[]) => {
    const payload = batch.map(r => ({ review_id: r.review_id, text: r.review_text, language: r.language }));
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reviews: payload, preferredProvider: provider })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "API Error");
    return data.results;
  };

  const handleAnalyze = async (batchesToRetry?: ProcessedRecord[][]) => {
    if (cleanedData.length === 0) return;
    setLoading(true); setError(null);
    cancelRef.current = false;
    
    const total = cleanedData.length;
    setProgress({ completed: 0, total });
    
    const BATCH_SIZE = 5;
    const batches: ProcessedRecord[][] = batchesToRetry || Array.from(
      { length: Math.ceil(total / BATCH_SIZE) }, 
      (_, i) => cleanedData.slice(i * BATCH_SIZE, (i + 1) * BATCH_SIZE)
    );
    
    let newResults = batchesToRetry ? [...results] : [];
    setResults(newResults);
    const newFailedBatches: ProcessedRecord[][] = [];
    setProgress({completed:newResults.length,total});

    for (let i = 0; i < batches.length; i++) {
      if (cancelRef.current) {newFailedBatches.push(...batches.slice(i)); break;}
      try {
        const batchResults = await processBatch(batches[i]);
        newResults = [...new Map<string,ClassificationResult>([...newResults,...batchResults].map((r:ClassificationResult)=>[r.review_id,r])).values()];
        setResults(newResults);
      } catch (err: unknown) {
        newFailedBatches.push(batches[i]);
        setError(`Failed a batch: ${err instanceof Error ? err.message : String(err)}`);
      }
      setProgress({ completed: newResults.length, total });
    }
    
    setFailedBatches(newFailedBatches);
    setLoading(false);
    fetch("/api/runs").then(res => res.json()).then(data => setSavedRuns(Array.isArray(data) ? data : []));
  };

  const handleDownload = () => {
    const blob = new Blob([JSON.stringify(results, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "gapradar-classifications.json"; a.click();
  };

  return (
    <main className="min-h-screen bg-slate-50 p-8 text-slate-950">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="border-b pb-4 flex justify-between items-end">
          <div>
            <Link href="/" className="text-sm text-teal-600 hover:underline">&larr; Back to Home</Link>
            <h1 className="text-3xl font-semibold mt-2">AI Analysis</h1>
            <p className="text-sm text-slate-500 mt-1">Local execution only. Synthetic data is sent to {provider}.</p>
          </div>
          <div className="flex gap-2">
            <select disabled={loading} value={provider} onChange={e => setProvider(e.target.value as "gemini" | "groq")} className="border rounded p-2 text-sm bg-white">
              <option value="gemini">Gemini</option>
              <option value="groq">Groq (Backup)</option>
            </select>
          </div>
        </header>

        {savedRuns.length > 0 && (
          <div className="bg-white p-6 rounded-xl shadow-sm border space-y-4">
            <h2 className="font-semibold">Saved Database Runs</h2>
            <select disabled={loading || sourceLoading} value={selectedRunId} onChange={e => loadRun(e.target.value)} className="w-full border rounded p-2 bg-white text-slate-950">
              <option value="">Select a saved run...</option>
              {savedRuns.map(run => (
                <option key={run.id} value={run.id}>
                  {new Date(run.created_at).toLocaleString()} - {run.provider} ({run.status}) - {run.completed_reviews}/{run.total_reviews} reviews
                </option>
              ))}
            </select>
          </div>
        )}

        {error && <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg">{error}</div>}

        <div className="bg-white p-6 rounded-xl shadow-sm border space-y-4">
          <h2 className="font-semibold">1. Upload Cleaned Data</h2>
          <input disabled={loading || sourceLoading} type="file" accept=".csv" onChange={handleFileUpload} className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100" />
          {cleanedData.length > 0 && <p className="text-sm text-teal-600 font-medium">Loaded {cleanedData.length} valid records.</p>}
        </div>

        {cleanedData.length > 0 && (
          <div className="bg-white p-6 rounded-xl shadow-sm border space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="font-semibold">2. Run Classification</h2>
              <div className="flex gap-2">
                {loading ? (
                  <button onClick={() => { cancelRef.current = true; }} className="px-4 py-2 bg-red-600 text-white rounded-lg">Stop</button>
                ) : (
                  <button onClick={() => handleAnalyze()} className="px-4 py-2 bg-slate-900 text-white rounded-lg">Start Analysis</button>
                )}
                {failedBatches.length > 0 && !loading && (
                  <button onClick={() => handleAnalyze(failedBatches)} className="px-4 py-2 bg-amber-600 text-white rounded-lg">Retry Failed ({failedBatches.length})</button>
                )}
              </div>
            </div>
            
            {progress.total > 0 && (
              <div className="w-full bg-slate-100 rounded-full h-2">
                <div className="bg-teal-600 h-2 rounded-full transition-all" style={{ width: `${(progress.completed / progress.total) * 100}%` }} />
              </div>
            )}
          </div>
        )}

        {sourceLoading && (
          <p className="rounded-lg bg-blue-50 p-4 text-sm text-blue-700">
            Loading original customer reviews...
          </p>
        )}

        {sourceError && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-sm text-red-700">{sourceError}</p>
            <button
              disabled={sourceLoading || !selectedRunId}
              onClick={() => loadRun(selectedRunId)}
              className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white disabled:opacity-50"
            >
              Retry source retrieval
            </button>
          </div>
        )}

        {results.length > 0 && (
          <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
            <div className="p-4 bg-slate-50 border-b flex justify-between items-center">
              <div><h2 className="font-semibold">Results ({results.length})</h2><p className="text-xs text-slate-600">{validCount} schema-valid · {results.length-validCount} invalid. Validity is not accuracy.</p></div>
              <button onClick={handleDownload} className="px-4 py-2 bg-teal-600 text-white rounded-lg text-sm">Download JSON</button>
            </div>
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b sticky top-0">
                  <tr><th className="p-3">ID</th><th className="p-3">Sentiment</th><th className="p-3">Type</th><th className="p-3">Theme</th><th className="p-3">Original review</th><th className="p-3">Evidence / validity</th><th className="p-3">Provider</th></tr>
                </thead>
                <tbody className="divide-y">
                  {results.map((r, i) => (
                    <tr key={i} className="hover:bg-slate-50">
                      <td className="p-3 text-xs text-slate-500">{r.review_id}</td>
                      <td className="p-3 capitalize">{r.sentiment}</td>
                      <td className="p-3 capitalize">{r.type}</td>
                      <td className="p-3 capitalize">{r.theme}</td>
                      <td className="p-3 min-w-[200px] max-w-sm whitespace-pre-wrap">{sourceTexts[r.review_id] ?? (sourceLoading ? "Loading..." : "Source text unavailable")}</td>
                      <td className="p-3 min-w-[140px] max-w-xs whitespace-pre-wrap text-slate-600">{r.evidence_quote || "No excerpt"}<span className="block text-xs text-amber-700">{!CLASSIFICATION_SCHEMA.safeParse(r).success ? "Invalid label" : !sourceTexts[r.review_id] ? "Source not checked" : !sourceTexts[r.review_id].includes(r.evidence_quote) || !r.evidence_quote.trim() ? "Unverified excerpt" : r.evidence_quote.trim().length < 15 ? "Short excerpt; inspect full review" : "Exact excerpt; verify meaning"}</span></td>
                      <td className="p-3 text-xs uppercase text-slate-500">{r.provider || 'Cache'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
