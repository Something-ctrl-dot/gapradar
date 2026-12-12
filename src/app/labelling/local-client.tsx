"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { labelSchema } from "@/lib/manual-labels";
const blank = {sentiment:"",type:"",theme:"",severity:""};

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
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [allLabels, setAllLabels] = useState<ManualLabel[]>([]);

  useEffect(() => {
    let ignore=false;
    Promise.all([fetch("/api/reviews"),fetch("/api/labels")]).then(async ([r,l]) => {
      if(!r.ok || !l.ok) throw new Error("Unable to load sample and labels");
      const [reviews,labels]=await Promise.all([r.json(),l.json()]);
      if(!Array.isArray(reviews)||!Array.isArray(labels)) throw new Error("Invalid response");
      if(!ignore) {setReviews(reviews); setAllLabels(labels);}
    }).catch(e=>{if(!ignore)setMessage(e instanceof Error?e.message:"Loading failed");}).finally(()=>{if(!ignore)setLoading(false);});
    return ()=>{ignore=true;};
  }, []);

  const completed = new Set(allLabels.map(l=>l.review_id));
  const current = reviews.find(r=>!completed.has(r.review_id));
  const completedCount = reviews.filter(r=>completed.has(r.review_id)).length;
  const needsSeverity = form.type === "complaint" || form.type === "wish";
  const candidate = {review_id:current?.review_id ?? "",sentiment:form.sentiment,type:form.type,theme:form.theme,severity:form.severity || null};
  const canSave=labelSchema.safeParse(candidate).success;
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if(!current || !canSave || saving) return;
    setSaving(true); setMessage("");
    try {
      const res=await fetch("/api/label",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(candidate)});
      const json=await res.json();
      if(!res.ok || !json.label) throw new Error(json.error || "Save failed");
      setAllLabels(old=>[...old,json.label]); setForm(blank); setMessage("Saved. Make independent selections for the next review.");
    } catch(e) {setMessage(e instanceof Error?e.message:"Save failed");}
    finally {setSaving(false);}
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(allLabels, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "manual-labels-export.json"; a.click();
  };

  if (loading) return <div className="p-8 text-slate-950">Loading...</div>;
  if (!reviews.length) return <div className="p-8 text-slate-950">{message || "No reviews found."}</div>;

  return (
    <main className="min-h-screen bg-slate-50 p-8 text-slate-950">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="border-b pb-4 flex justify-between items-end">
          <div>
            <Link href="/" className="text-sm text-teal-600 hover:underline">&larr; Back to Home</Link>
            <h1 className="text-3xl font-semibold mt-2">Manual Labelling</h1>
            <p className="text-sm text-slate-500">{completedCount} of {reviews.length} independently labelled</p>
          </div>
          <button onClick={handleExport} disabled={allLabels.length === 0} className="px-4 py-2 bg-slate-900 text-white rounded-lg text-sm disabled:opacity-50">
            Export Labels
          </button>
        </header>

        <p className="text-sm text-slate-600">Select labels from the review text alone. No AI predictions or preselected answers are shown. This evaluation cohort uses distinct normalized texts, balanced by language; translations can still be related. Legacy labels are preserved separately.</p>
        {!current ? <div className="rounded-xl border bg-white p-6">All reviews labelled. Export your labels above.</div> : <>
        <div className="bg-white p-6 rounded-xl shadow-sm border space-y-4">
          <div>
            <span className="text-xs font-bold uppercase text-slate-500">{current.review_id} | {current.brand} | {current.language}</span>
            <p className="mt-2 text-lg">{current.review_text}</p>
            <p className="mt-1 text-sm text-slate-500">Rating: {current.rating}/5</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="bg-white p-6 rounded-xl shadow-sm border space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Sentiment</label>
              <select value={form.sentiment} onChange={e => setForm({...form, sentiment: e.target.value})} className="w-full border rounded p-2 bg-white text-slate-950">
                <option value="">Choose sentiment</option><option value="positive">Positive</option><option value="neutral">Neutral</option><option value="negative">Negative</option><option value="mixed">Mixed</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Type</label>
              <select value={form.type} onChange={e => setForm({...form, type: e.target.value, severity: ""})} className="w-full border rounded p-2 bg-white text-slate-950">
                <option value="">Choose type</option><option value="praise">Praise</option><option value="complaint">Complaint</option><option value="wish">Wish</option><option value="question">Question</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Theme</label>
              <select value={form.theme} onChange={e => setForm({...form, theme: e.target.value})} className="w-full border rounded p-2 bg-white text-slate-950">
                <option value="">Choose theme</option><option value="taste">Taste</option><option value="price">Price</option><option value="quantity">Quantity</option><option value="packaging">Packaging</option><option value="freshness">Freshness</option><option value="nutrition">Nutrition</option><option value="ingredients">Ingredients</option><option value="availability">Availability</option><option value="texture">Texture</option><option value="convenience">Convenience</option><option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Severity (required for complaints/wishes)</label>
              <select disabled={!needsSeverity || saving} value={form.severity} onChange={e => setForm({...form, severity: e.target.value})} className="w-full border rounded p-2 bg-white text-slate-950">
                <option value="">{needsSeverity ? "Choose severity" : "Not applicable"}</option><option value="mild">Mild</option><option value="moderate">Moderate</option><option value="severe">Severe</option>
              </select>
            </div>
          </div>
          <button disabled={saving || !canSave} type="submit" className="w-full py-2 bg-teal-600 text-white rounded-lg disabled:opacity-50">
            {saving ? "Saving..." : "Save & Next"}
          </button>
          {message && <p className="text-center text-sm text-slate-600">{message}</p>}
        </form></>}
      </div>
    </main>
  );
}
