import PublicHome from "./demo/public-home";
import Link from "next/link";
import type { Metadata } from "next";
import sampleReviews from "@/data/sample-reviews.json";

type Language = "en" | "hi" | "hinglish";

type Review = {
  review_id: string;
  brand: string;
  product: string;
  review_text: string;
  rating: number;
  date: string;
  source: string;
  language: Language;
};

const reviews = sampleReviews as unknown as Review[];

const languageOrder: Language[] = ["en", "hi", "hinglish"];

const languageLabels: Record<Language, string> = {
  en: "English",
  hi: "Hindi",
  hinglish: "Hinglish",
};

const brands = Array.from(new Set(reviews.map((review) => review.brand))).sort();
const totalReviews = reviews.length;

const uniqueReviewTexts = new Set(
  reviews.map(review =>
    review.review_text
      .normalize("NFKC")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ")
  )
).size;

const repeatedTexts = totalReviews - uniqueReviewTexts;

const totalBrands = brands.length;
const totalLanguages = new Set(reviews.map((review) => review.language)).size;

const brandDistribution = brands.map((brand) => ({
  brand,
  count: reviews.filter((review) => review.brand === brand).length,
}));

const languageDistribution = languageOrder.map((language) => ({
  language,
  label: languageLabels[language],
  count: reviews.filter((review) => review.language === language).length,
}));

const coverage = brands.map((brand) => ({
  brand,
  counts: languageOrder.map((language) => ({
    language,
    count: reviews.filter(
      (review) => review.brand === brand && review.language === language,
    ).length,
  })),
}));

const previewReviews = languageOrder
  .map((language) => reviews.find((review) => review.language === language))
  .filter((review): review is Review => Boolean(review));

export const metadata: Metadata = {
  title: "GapRadar | Marketing Intelligence",
  description:
    "Explore unmet customer needs, compare fictional competitors and develop evidence-linked marketing hypotheses using a synthetic Indian healthy-snacks dataset.",
  openGraph: {
    title: "GapRadar | Marketing Intelligence",
    description: "Explore customer feedback, compare opportunities and review proposed marketing strategies in a recorded synthetic-data demonstration.",
    type: "website",
  },
};

function StatCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string | number;
  detail: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-2 text-4xl font-semibold tracking-tight text-slate-950 tabular-nums">
        {value}
      </p>
      <p className="mt-2 text-sm text-slate-500">{detail}</p>
    </div>
  );
}

export default function Home() {
  if (process.env.NODE_ENV === "production") {
    return <PublicHome/>;
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-950">
      <div className="mx-auto max-w-6xl px-6 py-10 sm:px-8 lg:px-10">
        <header className="flex flex-col gap-6 border-b border-slate-200 pb-8 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-lg font-bold text-white">
                GR
              </div>
              <p className="text-lg font-semibold tracking-tight">GapRadar</p>
              <span className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold tracking-wide text-teal-700">
                SYNTHETIC SAMPLE
              </span>
            </div>

            <h1 className="mt-6 max-w-3xl text-4xl font-semibold tracking-tight text-slate-950 sm:text-5xl">
              Find what customers are missing.
            </h1>

            <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600">
              Customer feedback is scattered across reviews, languages and brands.
              GapRadar connects this evidence to unmet needs and opportunity scores,
              helping marketing teams develop product, campaign and sales hypotheses
              for Indian healthy snacks. This is the local research workspace.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row md:flex-col md:items-end">
            <div className="flex gap-2">
              <a
                href="/labelling"
                className="inline-flex items-center justify-center rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-purple-700"
              >
                Manual Labelling
              </a>
              <a
                href="/analysis"
                className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                AI Analysis
              </a>
              <a
                href="/upload"
                className="inline-flex items-center justify-center rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800"
              >
                Upload CSV
              </a>
              <a
                href="/data/sample-reviews.csv"
                download
                className="inline-flex items-center justify-center rounded-xl bg-teal-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700"
              >
                Download CSV
              </a>
            </div>
            <p className="text-xs text-slate-500">
              {totalReviews} synthetic reviews · No real customer data
            </p>
          </div>
        </header>

        <section className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <h2 className="font-semibold text-amber-900">
            Dataset quality and limitations
          </h2>
          <p className="mt-2 text-sm leading-6 text-amber-900">
            This synthetic dataset contains {totalReviews} review records,
            {uniqueReviewTexts} unique normalized texts and
            {repeatedTexts} excess repeated texts.
            Repeated texts must not be treated as independent
            customer evidence.
          </p>
          <p className="mt-2 text-sm text-amber-900">
            Validation coverage is not AI accuracy. The human accuracy benchmark
            must be completed separately.
          </p>
        </section>


        <section className="mt-8 rounded-2xl border border-teal-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-semibold">
            Review Evidence Explorer
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Search synthetic customer reviews in English, Hindi and Hinglish.
          </p>
          <Link href="/rag"
            className="mt-4 inline-flex rounded-xl bg-teal-600 px-5 py-3 text-sm font-semibold text-white">
            Explore review evidence
          </Link>
        </section>

        <section className="mt-8 grid gap-4 sm:grid-cols-3">
          <StatCard
            label="Total reviews"
            value={totalReviews}
            detail="Saved synthetic dataset"
          />
          <StatCard
            label="Brands"
            value={totalBrands}
            detail="Fictional healthy snack brands"
          />
          <StatCard
            label="Languages"
            value={totalLanguages}
            detail="English, Hindi and Hinglish"
          />
        </section>

        <section className="mt-10 grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold tracking-tight text-slate-950">
              Brand-wise review distribution
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Every brand has an equal synthetic sample.
            </p>

            <div className="mt-5 space-y-4">
              {brandDistribution.map(({ brand, count }) => {
                const width =
                  totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;

                return (
                  <div key={brand}>
                    <div className="flex items-center justify-between gap-4 text-sm">
                      <span className="font-medium text-slate-800">{brand}</span>
                      <span className="font-semibold text-slate-950 tabular-nums">
                        {count}
                      </span>
                    </div>
                    <div className="mt-2 h-2 rounded-full bg-slate-100">
                      <div
                        className="h-2 rounded-full bg-teal-500"
                        style={{ width: `${width}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold tracking-tight text-slate-950">
              Language-wise review distribution
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              The sample is balanced across all three review languages.
            </p>

            <div className="mt-5 space-y-4">
              {languageDistribution.map(({ language, label, count }) => {
                const width =
                  totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;

                return (
                  <div key={language}>
                    <div className="flex items-center justify-between gap-4 text-sm">
                      <span className="font-medium text-slate-800">{label}</span>
                      <span className="font-semibold text-slate-950 tabular-nums">
                        {count}
                      </span>
                    </div>
                    <div className="mt-2 h-2 rounded-full bg-slate-100">
                      <div
                        className="h-2 rounded-full bg-teal-500"
                        style={{ width: `${width}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="mt-10 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 p-6">
            <h2 className="text-lg font-semibold tracking-tight text-slate-950">
              Brand-language coverage
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Every brand-language combination is present in the saved sample.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-6 py-4 font-semibold">Brand</th>
                  {languageOrder.map((language) => (
                    <th key={language} className="px-6 py-4 font-semibold">
                      {languageLabels[language]}
                    </th>
                  ))}
                  <th className="px-6 py-4 font-semibold">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {coverage.map(({ brand, counts }) => {
                  const rowTotal = counts.reduce((sum, item) => sum + item.count, 0);

                  return (
                    <tr key={brand}>
                      <td className="px-6 py-4 font-medium text-slate-950">
                        {brand}
                      </td>
                      {counts.map(({ language, count }) => (
                        <td
                          key={language}
                          className="px-6 py-4 text-slate-600 tabular-nums"
                        >
                          {count}
                        </td>
                      ))}
                      <td className="px-6 py-4 font-semibold text-slate-950 tabular-nums">
                        {rowTotal}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-10">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-slate-950">
                Review preview
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                One synthetic review from each language.
              </p>
            </div>
            <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
              Saved sample
            </span>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            {previewReviews.map((review) => (
              <article
                key={review.review_id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                    {languageLabels[review.language]}
                  </span>
                  <span className="text-xs text-slate-500">{review.date}</span>
                </div>

                <p className="mt-4 text-sm leading-6 text-slate-700">
                  {review.review_text}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">
                    {review.brand}
                  </span>
                  <span>·</span>
                  <span>{review.product}</span>
                  <span>·</span>
                  <span>{review.rating}/5</span>
                </div>
              </article>
            ))}
          </div>
        </section>

        <footer className="mt-12 border-t border-slate-200 pt-6 text-sm text-slate-500">
          <p>
            This homepage uses saved synthetic reviews. The Evidence Explorer
            uses a local multilingual embedding model.
          </p>
        </footer>
      </div>
    </main>
  );
}
