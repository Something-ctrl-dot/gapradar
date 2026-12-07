CREATE UNIQUE INDEX IF NOT EXISTS
    idx_agent_runs_active_fingerprint
ON public.agent_runs (input_fingerprint)
WHERE status = 'running';

CREATE UNIQUE INDEX IF NOT EXISTS
    idx_agent_runs_grounded_fingerprint
ON public.agent_runs (input_fingerprint)
WHERE input_fingerprint ~ '^[0-9a-f]{64}$';
