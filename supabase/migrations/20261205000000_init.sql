-- Enable pgvector
CREATE EXTENSION IF NOT EXISTS vector;

-- 1. reviews
CREATE TABLE public.reviews (
    review_id TEXT PRIMARY KEY,
    brand TEXT NOT NULL,
    product TEXT NOT NULL,
    review_text TEXT NOT NULL,
    rating INTEGER NOT NULL,
    date TEXT NOT NULL,
    source TEXT NOT NULL,
    language TEXT NOT NULL,
    embedding vector(768),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. analysis_runs
CREATE TABLE public.analysis_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    total_reviews INTEGER NOT NULL,
    completed_reviews INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. classifications
CREATE TABLE public.classifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    review_id TEXT REFERENCES public.reviews(review_id) ON DELETE CASCADE,
    run_id UUID REFERENCES public.analysis_runs(id) ON DELETE CASCADE,
    sentiment TEXT NOT NULL,
    type TEXT NOT NULL,
    theme TEXT NOT NULL,
    severity TEXT,
    confidence FLOAT NOT NULL,
    evidence_quote TEXT NOT NULL,
    rationale TEXT NOT NULL,
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. manual_labels (renamed from human_labels for consistency)
CREATE TABLE public.manual_labels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    review_id TEXT REFERENCES public.reviews(review_id) ON DELETE CASCADE,
    labeler_id TEXT NOT NULL,
    sentiment TEXT NOT NULL,
    type TEXT NOT NULL,
    theme TEXT NOT NULL,
    severity TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. analysis_cache
CREATE TABLE public.analysis_cache (
    cache_key TEXT PRIMARY KEY,
    result JSONB NOT NULL,
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analysis_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manual_labels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analysis_cache ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Service Role Only" ON public.reviews FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service Role Only" ON public.analysis_runs FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service Role Only" ON public.classifications FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service Role Only" ON public.manual_labels FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "Service Role Only" ON public.analysis_cache FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Revoke public access and Grant service_role access
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
GRANT ALL ON TABLE public.reviews TO service_role;
GRANT ALL ON TABLE public.analysis_runs TO service_role;
GRANT ALL ON TABLE public.classifications TO service_role;
GRANT ALL ON TABLE public.manual_labels TO service_role;
GRANT ALL ON TABLE public.analysis_cache TO service_role;
