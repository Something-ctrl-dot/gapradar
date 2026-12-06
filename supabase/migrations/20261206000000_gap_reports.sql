CREATE TABLE public.gap_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id UUID REFERENCES public.analysis_runs(id) ON DELETE CASCADE,
    target_brand TEXT NOT NULL,
    weights JSONB NOT NULL,
    brand_fit JSONB NOT NULL,
    results JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.gap_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service Role Only" ON public.gap_reports FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON public.gap_reports FROM anon, authenticated;
GRANT ALL ON TABLE public.gap_reports TO service_role;
