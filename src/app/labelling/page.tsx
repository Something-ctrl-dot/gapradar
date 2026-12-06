"use client";
import { useState, useEffect } from "react";
import Link from "next/link";

type Review = {
  review_id: string;
  brand: string;
  product: string;
  review_text: string;
  rating: number;
  language: string;
};

type ManualLabel = {
  id: string;
  review_id: string;
  labeler_id: string;
  sentiment: string;
  type: string;
  theme: string;
  severity: string | null;
};

export default function LabellingPage() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ sentiment: "positive", type: "praise", theme: "taste", severity: "" });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [allLabels, setAllLabels] = useState<ManualLabel[]>([]);

  useEffect(() => {
    fetch("/api/reviews").then(res => res.json()).then(data => { setReviews(data); setLoading(false); });
    fetch("/api/labels").then(res => res.json()).then(data => setAllLabels(Array.isArray(data) ? data : []));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviews[index]) return;
    setSaving(true); setMessage("");
    
    try {
      const res = await fetch("/api/label", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          review_id: reviews[index].review_id,
          sentiment: form.sentiment, type: form.type, theme: form.theme, severity: form.severity || null
        })
      });
      if (!res.ok) throw new Error("Failed to save");
      setMessage("Saved!"); setIndex(i => i + 1);
      fetch("/api/labels").then(res => res.json()).then(data => setAllLabels(Array.isArray(data) ? data : []));
    } catch {
      setMessage("Error saving label.");
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(allLabels, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "manual-labels-export.json"; a.click();
  };

  if (loading) return <div className="p-8 text-slate-950">Loading...</div>;
  if (!reviews.length) return <div className="p-8 text-slate-950">No reviews found. Did you run the seed script?</div>;

  const current = reviews[index] || reviews[0];

  return (
    <main className="min-h-screen bg-slate-50 p-8 text-slate-950">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="border-b pb-4 flex justify-between items-end">
          <div>
            <Link href="/" className="text-sm text-teal-600 hover:underline">&larr; Back to Home</Link>
            <h1 className="text-3xl font-semibold mt-2">Manual Labelling</h1>
            <p className="text-sm text-slate-500">Review {index + 1} of {Math.min(reviews.length, 100)}</p>
          </div>
          <button onClick={handleExport} disabled={allLabels.length === 0} className="px-4 py-2 bg-slate-900 text-white rounded-lg text-sm disabled:opacity-50">
            Export Labels
          </button>
        </header>

        <div className="bg-white p-6 rounded-xl shadow-sm border space-y-4">
          <div>
            <span className="text-xs font-bold uppercase text-slate-500">{current.brand} | {current.language}</span>
            <p className="mt-2 text-lg">{current.review_text}</p>
            <p className="mt-1 text-sm text-slate-500">Rating: {current.rating}/5</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="bg-white p-6 rounded-xl shadow-sm border space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Sentiment</label>
              <select value={form.sentiment} onChange={e => setForm({...form, sentiment: e.target.value})} className="w-full border rounded p-2 bg-white text-slate-950">
                <option value="positive">Positive</option><option value="neutral">Neutral</option><option value="negative">Negative</option><option value="mixed">Mixed</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Type</label>
              <select value={form.type} onChange={e => setForm({...form, type: e.target.value})} className="w-full border rounded p-2 bg-white text-slate-950">
                <option value="praise">Praise</option><option value="complaint">Complaint</option><option value="wish">Wish</option><option value="question">Question</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Theme</label>
              <select value={form.theme} onChange={e => setForm({...form, theme: e.target.value})} className="w-full border rounded p-2 bg-white text-slate-950">
                <option value="taste">Taste</option><option value="price">Price</option><option value="quantity">Quantity</option><option value="packaging">Packaging</option><option value="freshness">Freshness</option><option value="nutrition">Nutrition</option><option value="ingredients">Ingredients</option><option value="availability">Availability</option><option value="texture">Texture</option><option value="convenience">Convenience</option><option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Severity (optional)</label>
              <select value={form.severity} onChange={e => setForm({...form, severity: e.target.value})} className="w-full border rounded p-2 bg-white text-slate-950">
                <option value="">None</option><option value="mild">Mild</option><option value="moderate">Moderate</option><option value="severe">Severe</option>
              </select>
            </div>
          </div>
          <button disabled={saving} type="submit" className="w-full py-2 bg-teal-600 text-white rounded-lg disabled:opacity-50">
            {saving ? "Saving..." : "Save & Next"}
          </button>
          {message && <p className="text-center text-sm text-slate-600">{message}</p>}
        </form>
      </div>
    </main>
  );
}
