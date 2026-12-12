"use client";
import { useState, useRef } from "react";
import Link from "next/link";
import { processCSV, ProcessResult } from "@/lib/csv-processor";
import { exportCleanCSV } from "@/lib/csv-export";
import { textQuality } from "@/lib/text-quality";

export default function UploadPage() {
  const [result, setResult] = useState<ProcessResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filterBrand, setFilterBrand] = useState("All");
  const [filterLang, setFilterLang] = useState("All");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleProcess = (file: File) => {
    setError(null); setResult(null);
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        setResult(processCSV(file, text));
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Error processing file");
      }
    };
    reader.readAsText(file, "UTF-8");
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files?.[0]) handleProcess(e.dataTransfer.files[0]);
  };

  const loadSample = async () => {
    try {
      const res = await fetch("/data/sample-reviews.csv");
      const blob = await res.blob();
      handleProcess(new File([blob], "sample.csv", { type: "text/csv" }));
    } catch { setError("Failed to load sample dataset."); }
  };

  const handleDownload = () => {
    if (!result?.accepted.length) return;
    const blob = new Blob([exportCleanCSV(result.accepted)], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "cleaned-reviews.csv"; a.click();
  };

  const quality = textQuality(result?.accepted ?? []);
  const filtered = result?.accepted.filter(r => 
    (filterBrand === "All" || r.brand === filterBrand) && 
    (filterLang === "All" || r.language === filterLang)
  ) || [];

  return (
    <main className="min-h-screen bg-slate-50 p-8 text-slate-950">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="border-b pb-4">
          <Link href="/" className="text-sm font-medium text-teal-600 hover:underline">&larr; Back to Home</Link>
          <h1 className="text-3xl font-semibold mt-2">Upload Reviews</h1>
          <p className="mt-3 text-sm text-slate-600">
            Use synthetic or non-sensitive CSV files only.
            Cleaning runs in this browser. Export the cleaned
            records to retain them. Uploading here does not
            automatically classify reviews or save them to the database.
            Automated redaction is not a guarantee of anonymisation.
          </p>
        </header>
        
        <section onDragOver={(e) => e.preventDefault()} onDrop={handleDrop} className="border-2 border-dashed p-12 text-center bg-white rounded-2xl shadow-sm">
          <input type="file" accept=".csv" className="hidden" ref={fileInputRef} onChange={(e) => e.target.files?.[0] && handleProcess(e.target.files[0])} />
          <p className="text-slate-600 mb-4">Drag and drop a UTF-8 CSV file (Max 1MB, 300 records).</p>
          <div className="flex justify-center gap-4">
            <button onClick={() => fileInputRef.current?.click()} className="px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700">Select File</button>
            <button onClick={loadSample} className="px-4 py-2 bg-slate-200 text-slate-800 rounded-lg hover:bg-slate-300">Load Synthetic Sample</button>
          </div>
        </section>

        {error && <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg">{error}</div>}

        {result && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded-xl shadow-sm border"><p className="text-sm text-slate-500">Total Input</p><p className="text-2xl font-bold">{result.metrics.totalInput}</p></div>
              <div className="bg-white p-4 rounded-xl shadow-sm border"><p className="text-sm text-slate-500">Accepted Clean</p><p className="text-2xl font-bold text-teal-600">{result.metrics.accepted}</p></div>
              <div className="bg-white p-4 rounded-xl shadow-sm border"><p className="text-sm text-slate-500">Invalid</p><p className="text-2xl font-bold text-red-500">{result.metrics.invalid}</p></div>
              <div className="bg-white p-4 rounded-xl shadow-sm border"><p className="text-sm text-slate-500">Same-brand duplicates removed</p><p className="text-2xl font-bold text-amber-500">{result.metrics.duplicates}</p></div>
            </div>
            
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm space-y-2">
              <h2 className="font-semibold">Text quality of accepted records</h2>
              <p>{result.metrics.uniqueTexts} unique normalized texts · {result.metrics.excessRepeatedTexts} excess repeated texts · {quality.repeatedIds.size} records in repeated-text groups.</p>
              <p className="text-slate-600">Cross-brand matches are retained to preserve brand attribution. Do not treat repeated texts as independent customer evidence.</p>
              {result.warnings.map(w => <p key={w} className="text-amber-800">{w}</p>)}
              {(result.errors.length > 0 || result.duplicates.length > 0) && <details><summary className="cursor-pointer font-medium">Review rejected rows</summary><ul className="mt-2 list-disc pl-5">{[...result.errors, ...result.duplicates].map((r,i) => <li key={i}>Row {r.rowNumber}: {r.message}</li>)}</ul></details>}
            </div>
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800">
              <p><strong>Redactions:</strong> {result.metrics.redactedRecords} records contained PII. Total replacements: {result.metrics.totalReplacements}.</p>
            </div>

            <div className="bg-white border rounded-xl shadow-sm overflow-hidden">
              <div className="p-4 bg-slate-50 border-b flex flex-wrap gap-4 items-center justify-between">
                <div className="flex gap-4">
                  <select value={filterBrand} onChange={e => setFilterBrand(e.target.value)} className="border rounded p-2 text-sm">
                    <option value="All">All Brands</option><option value="Sample Brand A">Brand A</option><option value="Sample Brand B">Brand B</option><option value="Sample Brand C">Brand C</option>
                  </select>
                  <select value={filterLang} onChange={e => setFilterLang(e.target.value)} className="border rounded p-2 text-sm">
                    <option value="All">All Languages</option><option value="en">English</option><option value="hi">Hindi</option><option value="hinglish">Hinglish</option>
                  </select>
                  <button onClick={() => { setFilterBrand("All"); setFilterLang("All"); }} className="text-sm text-slate-500 hover:underline">Reset</button>
                </div>
                <span className="text-sm text-slate-600">Showing {filtered.length} of {result.accepted.length}</span>
                <button onClick={handleDownload} disabled={result.accepted.length === 0} className="px-4 py-2 bg-slate-900 text-white rounded-lg disabled:opacity-50 text-sm">Download all cleaned CSV</button>
              </div>

              {filtered.length === 0 ? (
                <div className="p-12 text-center text-slate-500">No valid reviews match your filters.</div>
              ) : (
                <div className="overflow-x-auto max-h-96">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 border-b sticky top-0"><tr><th className="p-3">ID</th><th className="p-3">Brand</th><th className="p-3">Review</th><th className="p-3">Lang</th></tr></thead>
                    <tbody className="divide-y">
                      {filtered.map(r => (
                        <tr key={r.review_id} className="hover:bg-slate-50"><td className="p-3 text-xs text-slate-500">{r.review_id}</td><td className="p-3">{r.brand}</td><td className="p-3 max-w-md whitespace-pre-wrap break-words">{r.review_text}{quality.repeatedIds.has(r.review_id) && <span className="block text-xs text-amber-700 mt-1">Repeated text across brands</span>}</td><td className="p-3 uppercase">{r.language}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
