-- Wan admin panel per-user build history (2026-11-29).
-- Backs /admin/wan: each job started from the panel is recorded against
-- the admin who started it, so the build list and downloads can be scoped
-- per user (the superuser sees everything). Writes go through
-- /api/admin/wan/* (requireAdmin + service role); RLS below is
-- defense-in-depth for direct client access.
-- NOT YET APPLIED to the live DB — apply via Supabase SQL editor / CLI, then merge the PR.

CREATE TABLE IF NOT EXISTS public.wan_jobs (
  job_id     TEXT PRIMARY KEY,
  user_email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wan_jobs_user ON public.wan_jobs (user_email);

ALTER TABLE public.wan_jobs ENABLE ROW LEVEL SECURITY;

-- Authenticated users see only their own rows (match the JWT email).
DROP POLICY IF EXISTS "Wan jobs view own" ON public.wan_jobs;
CREATE POLICY "Wan jobs view own"
  ON public.wan_jobs
  FOR SELECT TO authenticated
  USING (lower(user_email) = lower(auth.jwt() ->> 'email'));
