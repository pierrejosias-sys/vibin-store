-- Admin catalog team voting (2026-11-29).
-- Backs /admin/catalog: each admin votes heart/thumbs/pass per catalog piece.
-- Writes go through /api/admin/catalog/votes (requireAdmin + service role);
-- RLS below is defense-in-depth for direct client access.
-- NOT YET APPLIED to the live DB — apply via Supabase SQL editor / CLI, then merge the PR.

CREATE TABLE IF NOT EXISTS public.catalog_votes (
  piece_id   TEXT NOT NULL,
  user_email TEXT NOT NULL,
  vote       TEXT NOT NULL CHECK (vote IN ('heart', 'thumbs', 'pass')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (piece_id, user_email)
);

CREATE INDEX IF NOT EXISTS idx_catalog_votes_piece ON public.catalog_votes (piece_id);

ALTER TABLE public.catalog_votes ENABLE ROW LEVEL SECURITY;

-- Authenticated users manage only their own rows (match the JWT email).
DROP POLICY IF EXISTS "Catalog votes view own" ON public.catalog_votes;
CREATE POLICY "Catalog votes view own" ON public.catalog_votes
  FOR SELECT TO authenticated
  USING (lower(user_email) = lower(auth.jwt() ->> 'email'));

DROP POLICY IF EXISTS "Catalog votes insert own" ON public.catalog_votes;
CREATE POLICY "Catalog votes insert own" ON public.catalog_votes
  FOR INSERT TO authenticated
  WITH CHECK (lower(user_email) = lower(auth.jwt() ->> 'email'));

DROP POLICY IF EXISTS "Catalog votes update own" ON public.catalog_votes;
CREATE POLICY "Catalog votes update own" ON public.catalog_votes
  FOR UPDATE TO authenticated
  USING (lower(user_email) = lower(auth.jwt() ->> 'email'))
  WITH CHECK (lower(user_email) = lower(auth.jwt() ->> 'email'));

DROP POLICY IF EXISTS "Catalog votes delete own" ON public.catalog_votes;
CREATE POLICY "Catalog votes delete own" ON public.catalog_votes
  FOR DELETE TO authenticated
  USING (lower(user_email) = lower(auth.jwt() ->> 'email'));

-- Seed: Josias's existing verdicts from the concept log / gallery spaces (58 total).
-- Mapping: approved -> heart, heart -> heart, thumbs -> thumbs, pass -> pass.
-- 4 'maybe' verdicts are intentionally NOT seeded (not a yes/no).
-- CONFIRM before applying: the email below must be Josias's admin login email.
-- If it differs, fix with: UPDATE public.catalog_votes SET user_email = '<correct>' WHERE user_email = 'josiaspierre783+muse@gmail.com';
INSERT INTO public.catalog_votes (piece_id, user_email, vote) VALUES
  ('gal-ph-box-inside', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('gal-ph-box-lid', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('gal-ph-box-life', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('gal-ph-build-sheets', 'josiaspierre783+muse@gmail.com', 'pass'),
  ('gal-ph-cargo-joggers', 'josiaspierre783+muse@gmail.com', 'pass'),
  ('gal-ph-drop1-flatlay', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('gal-ph-favicon', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('gal-ph-hoodie-gasoline', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('gal-ph-lanyards', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('gal-ph-tags-qr', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('gal-ph-tech-shorts-back-clean', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('gal-ph-tech-shorts-back-v1', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('gal-ph-tech-shorts-front', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('gal-ph-tee-move-different', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('gal-ph-windbreaker', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('gal-reflective-long-leg-briefs', 'josiaspierre783+muse@gmail.com', 'thumbs'),
  ('log-006', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-007', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-008', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-015', 'josiaspierre783+muse@gmail.com', 'thumbs'),
  ('log-016', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-017', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-018', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-019', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-020', 'josiaspierre783+muse@gmail.com', 'thumbs'),
  ('log-021', 'josiaspierre783+muse@gmail.com', 'thumbs'),
  ('log-022', 'josiaspierre783+muse@gmail.com', 'pass'),
  ('log-023', 'josiaspierre783+muse@gmail.com', 'thumbs'),
  ('log-024', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-025', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-029', 'josiaspierre783+muse@gmail.com', 'thumbs'),
  ('log-031', 'josiaspierre783+muse@gmail.com', 'thumbs'),
  ('log-033', 'josiaspierre783+muse@gmail.com', 'thumbs'),
  ('log-034', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-035', 'josiaspierre783+muse@gmail.com', 'thumbs'),
  ('log-037', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-039', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-041', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-043', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-044', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-047', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-050', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-051', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-053', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-056', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-059', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-062', 'josiaspierre783+muse@gmail.com', 'thumbs'),
  ('log-066', 'josiaspierre783+muse@gmail.com', 'thumbs'),
  ('log-067', 'josiaspierre783+muse@gmail.com', 'thumbs'),
  ('log-070', 'josiaspierre783+muse@gmail.com', 'thumbs'),
  ('log-074', 'josiaspierre783+muse@gmail.com', 'thumbs'),
  ('log-078', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-082', 'josiaspierre783+muse@gmail.com', 'heart'),
  ('log-083', 'josiaspierre783+muse@gmail.com', 'heart')
ON CONFLICT (piece_id, user_email) DO NOTHING;
