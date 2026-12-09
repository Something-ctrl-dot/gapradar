"use client";

import { useState } from "react";
import Link from "next/link";
import {
  themes,
  type RagResponse
} from "@/lib/rag/contracts";

export default function RagPage() {
  const [query, setQuery] = useState("");
  const [theme, setTheme] = useState("freshness");
  const [feedback, setFeedback] = useState("unmet");
  const [brand, setBrand] = useState("");
  const [language, setLanguage] = useState("");
  const [result, setResult] =
    useState<RagResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function search() {
    setLoading(true);
    setError("");
    setResult(null);

    try {
      const response = await fetch("/api/rag", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          query,
          theme: theme || null,
          feedback,
          brand: brand || null,
          language: language || null,
          limit: 5
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Search failed"
        );
      }

      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Search failed"
      );
    } finally {
      setLoading(false);
    }
  }

  const field =
    "w-full rounded-lg border border-gray-300 bg-white p-3 text-gray-900";

  return (
    <main className="min-h-screen bg-gray-50 text-gray-900">
      <div className="mx-auto max-w-5xl px-6 py-10">
        <Link href="/" className="text-sm text-teal-700">
          Back to GapRadar
        </Link>

        <p className="mt-8 text-xs font-semibold uppercase tracking-widest text-teal-700">
          Evidence Intelligence
        </p>

        <h1 className="mt-2 text-3xl font-bold">
          Review Evidence Explorer
        </h1>

        <p className="mt-3 text-gray-600">
          Search synthetic customer reviews by meaning,
          not just keywords.
        </p>

        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm">
          Synthetic dataset. Classification filters may
          contain errors. Repeated review text is flagged
          and should not count as independent evidence.
        </div>

        <form
          className="mt-6 rounded-xl border bg-white p-6"
          onSubmit={e => {
            e.preventDefault();
            void search();
          }}
        >
          <label htmlFor="query" className="font-semibold">
            What do you want to investigate?
          </label>

          <textarea
            id="query"
            className={`${field} mt-2`}
            rows={3}
            maxLength={300}
            placeholder="Why do snacks lose their crunch after opening?"
            value={query}
            onChange={e => setQuery(e.target.value)}
          />

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-sm">
              Theme
              <select
                className={field}
                value={theme}
                onChange={e => setTheme(e.target.value)}
              >
                <option value="">All themes</option>
                {themes.map(t => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm">
              Feedback
              <select
                className={field}
                value={feedback}
                onChange={e => setFeedback(e.target.value)}
              >
                <option value="all">All feedback</option>
                <option value="unmet">Unmet needs</option>
                <option value="praise">Praise</option>
              </select>
            </label>

            <label className="text-sm">
              Brand
              <select
                className={field}
                value={brand}
                onChange={e => setBrand(e.target.value)}
              >
                <option value="">All brands</option>
                {["A", "B", "C"].map(b => (
                  <option key={b} value={`Sample Brand ${b}`}>
                    Sample Brand {b}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm">
              Language
              <select
                className={field}
                value={language}
                onChange={e => setLanguage(e.target.value)}
              >
                <option value="">All languages</option>
                <option value="en">English</option>
                <option value="hi">Hindi</option>
                <option value="hinglish">Hinglish</option>
              </select>
            </label>
          </div>

          <button
            type="submit"
            disabled={loading || query.trim().length < 3}
            className="mt-5 rounded-lg bg-teal-700 px-5 py-3 font-medium text-white disabled:opacity-50"
          >
            {loading ? "Retrieving evidence..." : "Search reviews"}
          </button>
        </form>

        {error && (
          <p role="alert" className="mt-4 text-red-700">
            {error}
          </p>
        )}

        {result && (
          <section className="mt-8" aria-live="polite">
            <h2 className="text-xl font-semibold">
              {result.results.length} evidence records
            </h2>

            <p className="mt-2 text-sm text-gray-600">
              Translations or paraphrases may describe the same experience; do not count them as independent evidence. Similarity measures semantic closeness,
              not factual accuracy.
            </p>

            {result.results.length === 0 && (
              <p className="mt-4">
                No indexed reviews match these filters.
                Try broadening your search.
              </p>
            )}

            {result.results.map(r => (
              <article
                key={r.review_id}
                className="mt-4 rounded-xl border bg-white p-5"
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-semibold text-teal-700">
                    [{r.review_id}]
                  </span>
                  <span className="font-mono text-sm">
                    Similarity: {r.similarity.toFixed(3)}
                  </span>
                </div>

                <p className="mt-1 text-sm text-gray-500">
                  {r.brand} · {({en:"English",hi:"Hindi",hinglish:"Hinglish"} as const)[r.language]}
                </p>

                <p className="mt-4 leading-relaxed">
                  {r.review_text}
                </p>

                {r.duplicate_review_ids.length > 0 && (
                  <p className="mt-3 text-sm text-amber-800">
                    Identical text also appears in:{" "}
                    {r.duplicate_review_ids.join(", ")}.
                    Do not count as independent evidence.
                  </p>
                )}
              </article>
            ))}

            <p className="mt-6 break-all text-xs text-gray-500">
              Retrieval model: {result.model}
            </p>
          </section>
        )}
      </div>
    </main>
  );
}
