ALTER TABLE public.agent_runs
  ADD COLUMN IF NOT EXISTS original_strategist_output JSONB,
  ADD COLUMN IF NOT EXISTS revised_strategist_output JSONB,
  ADD COLUMN IF NOT EXISTS critic1_output JSONB,
  ADD COLUMN IF NOT EXISTS critic2_output JSONB,
  ADD COLUMN IF NOT EXISTS revision_count INT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS approval_status TEXT DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS approval_reason TEXT,
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS lock_token TEXT,
  ADD COLUMN IF NOT EXISTS lock_acquired_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_agent_runs_lock ON public.agent_runs(lock_token) WHERE lock_token IS NOT NULL;
