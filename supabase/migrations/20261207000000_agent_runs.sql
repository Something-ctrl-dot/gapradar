CREATE TABLE public.agent_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gap_report_id UUID REFERENCES public.gap_reports(id) ON DELETE CASCADE,
    theme TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'running',
    stage TEXT NOT NULL,
    input_fingerprint TEXT NOT NULL,
    analyst_output JSONB,
    strategist_output JSONB,
    analyst_provider TEXT,
    analyst_model TEXT,
    strategist_provider TEXT,
    strategist_model TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.agent_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service Role Only" ON public.agent_runs FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE ALL ON public.agent_runs FROM anon, authenticated;
GRANT ALL ON TABLE public.agent_runs TO service_role;
