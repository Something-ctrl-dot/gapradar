"use client";

import { useState, useMemo } from "react";
import Link from "next/link";

import {
  getRecordedSearches,
  searchDemoEvidence,
  repeatedIds
} from "@/lib/demo/rag";

import { themes } from "@/lib/rag/contracts";

const searches = getRecordedSearches();

const panel =
  "rounded-xl border bg-white p-5 shadow-sm space-y-4";

const field =
  "w-full rounded-lg border bg-white p-2 text-sm";

export default function EvidenceClient() {
  const [mode, setMode] =
    useState<"recorded" | "keyword">("recorded");

  const [selected, setSelected] = useState(0);

  const [query, setQuery] = useState("");
  const [brand, setBrand] = useState("");
  const [theme, setTheme] = useState("");
  const [language, setLanguage] = useState("");

  const search = searches[selected];

  const matches = useMemo(
    () => searchDemoEvidence(
      query, { brand, theme, language }
    ),
    [query, brand, theme, language]
  );

  function exportResults() {
    const payload = mode === "recorded"
      ? {
          mode: "recorded-semantic-retrieval",
          syntheticData: true,
          search,
          limitations: [
            "Recorded results, not live semantic search.",
            "Similarity is not accuracy."
          ]
        }
      : {
          mode: "literal-keyword-search",
          syntheticData: true,
          query,
          filters: {brand, theme, language},
          records: matches.map(r => ({
            ...r,
            duplicate_review_ids: repeatedIds(r.review_id)
          })),
          limitations: [
            "Literal text matching, not semantic retrieval.",
            "Only validated historical classifications.",
            "Repeated records are not independent customers."
          ]
        };

    const url = URL.createObjectURL(
      new Blob(
        [JSON.stringify(payload, null, 2)],
        {type: "application/json"}
      )
    );

    const a = document.createElement("a");
    a.href = url;
    a.download = "gapradar-demo-evidence.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-6 text-slate-900">

      <header>
        <p className="text-xs font-semibold uppercase text-teal-700">
          Public demonstration
        </p>
        <h1 className="mt-2 text-3xl font-bold">
          Review Evidence Explorer
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Explore multilingual synthetic review evidence.
        </p>
        <Link href="/demo/dashboard"
          className="text-sm text-teal-700 underline">
          Explore the source dashboard
        </Link>
      </header>

      <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        Semantic results were recorded from the actual local
        retrieval pipeline. Keyword searches run interactively
        in this browser. No public database requests or live
        embedding model execution. Similarity is not accuracy.
        Translated reviews may describe related observations.
      </section>

      <div className="flex flex-wrap gap-3">
        {([
          ["recorded","Recorded semantic searches"],
          ["keyword","Interactive keyword search"]
        ] as const).map(([key,label]) => (
          <button
            key={key}
            aria-pressed={mode === key}
            onClick={() => setMode(key)}
            className={
              "rounded-lg border px-4 py-2 text-sm font-semibold " +
              (mode === key
                ? "bg-teal-700 text-white"
                : "bg-white text-slate-700")
            }
          >
            {label}
          </button>
        ))}
      </div>

      {mode === "recorded" ? (
        <>
          <section className={panel}>
            <h2 className="font-semibold">
              Select a recorded query
            </h2>

            <select
              aria-label="Recorded query"
              className={field}
              value={selected}
              onChange={e => setSelected(Number(e.target.value))}
            >
              {searches.map((s,i) => (
                <option key={s.title} value={i}>
                  {s.title}
                </option>
              ))}
            </select>

            <p className="text-lg font-medium">
              {search.request.query}
            </p>

            <p className="text-sm text-slate-600">
              Theme: {search.request.theme} ·
              {" "}Unmet needs · All brands and languages
            </p>

            <p className="break-all text-xs text-slate-500">
              Recorded embedding model: {search.model}
            </p>

            <p className="text-sm text-slate-600">
              Original rankings preserved. Some results
              match the broad theme rather than the
              precise query.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-semibold">
              {search.results.length} recorded retrieval results
            </h2>

            {search.results.map(r => (
              <article key={r.review_id} className={panel}>
                <div className="flex flex-wrap justify-between gap-2">
                  <strong className="text-teal-700">
                    Rank {r.originalRank} · {r.review_id}
                  </strong>
                  <span className="font-mono text-sm">
                    Similarity: {r.similarity.toFixed(3)}
                  </span>
                </div>

                <p className="text-sm text-slate-600">
                  {r.brand} · {r.language}
                </p>

                <p>{r.review_text}</p>

                {r.publicEligible ? (
                  <blockquote className="border-l-2 border-teal-500 pl-3 text-sm text-slate-700">
                    Evidence excerpt: {r.evidenceQuote}
                  </blockquote>
                ) : (
                  <p className="text-sm text-red-700">
                    Excluded under public validation rules.
                  </p>
                )}

                {r.duplicate_review_ids.length > 0 && (
                  <p className="text-sm text-amber-800">
                    Repeated text: {r.duplicate_review_ids.join(", ")}.
                    Do not count as independent evidence.
                  </p>
                )}
              </article>
            ))}
          </section>
        </>
      ) : (
        <>
          <section className={panel}>
            <h2 className="font-semibold">
              Search validated review text
            </h2>

            <p className="text-sm text-slate-600">
              Case-insensitive literal matching of review
              text or review ID. Not semantic search.
            </p>

            <input
              className={field}
              aria-label="Keyword or review ID"
              placeholder="Try zip lock or GR-110"
              maxLength={300}
              value={query}
              onChange={e => setQuery(e.target.value)}
            />

            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-sm">
                Brand
                <select className={field}
                  value={brand}
                  onChange={e => setBrand(e.target.value)}>
                  <option value="">All brands</option>
                  {["A","B","C"].map(b => (
                    <option key={b} value={"Sample Brand "+b}>
                      Sample Brand {b}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm">
                Theme
                <select className={field}
                  value={theme}
                  onChange={e => setTheme(e.target.value)}>
                  <option value="">All themes</option>
                  {themes.map(t => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>

              <label className="text-sm">
                Language
                <select className={field}
                  value={language}
                  onChange={e => setLanguage(e.target.value)}>
                  <option value="">All languages</option>
                  <option value="en">English</option>
                  <option value="hi">Hindi</option>
                  <option value="hinglish">Hinglish</option>
                </select>
              </label>
            </div>

            <button
              onClick={() => {
                setQuery("");
                setBrand("");
                setTheme("");
                setLanguage("");
              }}
              className="text-sm text-teal-700 underline"
            >
              Reset search and filters
            </button>
          </section>

          <section className="space-y-3" aria-live="polite">
            <h2 className="font-semibold">
              {matches.length} matching validated records
            </h2>

            {!matches.length && (
              <p>No matching evidence. Try another keyword.</p>
            )}

            {matches.map(r => (
              <article key={r.review_id} className={panel}>
                <strong className="text-teal-700">
                  {r.review_id} · {r.brand}
                </strong>

                <p className="text-sm text-slate-600">
                  {r.language} · {r.classification?.theme} ·
                  {" "}{r.classification?.type}
                </p>

                <p>{r.review_text}</p>

                <blockquote className="border-l-2 border-teal-500 pl-3 text-sm">
                  Evidence excerpt: {r.classification?.evidence_quote}
                </blockquote>

                {repeatedIds(r.review_id).length > 0 && (
                  <p className="text-sm text-amber-800">
                    Repeated text: {repeatedIds(r.review_id).join(", ")}
                  </p>
                )}
              </article>
            ))}
          </section>
        </>
      )}

      <button
        onClick={exportResults}
        disabled={mode === "keyword" && !matches.length}
        className="sticky bottom-4 rounded-lg bg-slate-900 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
      >
        Export evidence JSON
      </button>
    </main>
  );
}
