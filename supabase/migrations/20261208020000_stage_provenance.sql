ALTER TABLE public.agent_runs
  ADD COLUMN IF NOT EXISTS analyst_cached BOOLEAN,
  ADD COLUMN IF NOT EXISTS strategist_cached BOOLEAN,
  ADD COLUMN IF NOT EXISTS critic1_provider TEXT,
  ADD COLUMN IF NOT EXISTS critic1_model TEXT,
  ADD COLUMN IF NOT EXISTS critic1_cached BOOLEAN,
  ADD COLUMN IF NOT EXISTS revised_strategist_provider TEXT,
  ADD COLUMN IF NOT EXISTS revised_strategist_model TEXT,
  ADD COLUMN IF NOT EXISTS critic2_provider TEXT,
  ADD COLUMN IF NOT EXISTS critic2_model TEXT;
