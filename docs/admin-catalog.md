# Admin Catalog — /admin/catalog

Internal magazine catalog with team voting. Lives behind the existing admin gate
(`app/admin/layout.js` → `requireAdmin()`): signed-out visitors are redirected to
`/admin/login`, and only `profiles.is_admin` accounts (plus the `ADMIN_EMAILS`
allowlist when set) can open it or vote.

## What shipped in this branch

- `app/admin/catalog/page.js` — grid, category/collection filters, search,
  Picks + "Not voted yet" views, piece detail (front/back/inner), ON PEOPLE section.
- `app/lib/catalog-data.json` — 273 pieces / 490 photos (concept log + library +
  legacy gallery spaces, deduped) + 4 on-model photos. Generated 2026-11-29.
- `app/api/admin/catalog/votes/route.js` — GET all votes, POST own vote
  (requireAdmin + service role, same pattern as /api/admin/orders).
- `supabase/migrations/20261129120000_catalog_votes.sql` — `catalog_votes` table,
  own-row RLS, and Josias's seeded verdicts (54; approved→heart, 4 "maybe" skipped).
- Nav link "Catalog" in the admin sidebar.

## Before it goes live (Josias)

1. **Apply the migration** in Supabase (SQL editor or CLI). Until then the page
   browses fine and shows a "voting table not created yet" notice.
   Confirm the seed email in the migration matches your admin login email.
2. **Host the images** (65 MB: 490 large + 490 thumbs + 4 people). Pick one:
   - **Git (simplest):** `git add public/catalog && git commit && git push` on this
     branch. The page defaults to `/catalog` — no env change needed.
   - **Supabase Storage:** run `node scripts/upload-catalog-images.mjs` with
     `SUPABASE_SERVICE_ROLE_KEY` set, then set `NEXT_PUBLIC_CATALOG_IMAGE_BASE`
     in Vercel to the printed URL and redeploy.
3. **Add team members** so they can vote: each person needs a Supabase account
   with `profiles.is_admin = true`, and if `ADMIN_EMAILS` is set in Vercel, their
   email must be on that list too. (Allowlist currently covers 3 accounts.)
4. Merge the PR → Vercel deploys main.

## Regenerating the data

The dataset was generated from `~/workspace/vibin-catalog/catalog-full.json`
merged with the legacy gallery spaces. To refresh after new concept batches,
regenerate `app/lib/catalog-data.json` with the same shape
(`{ pieces: [...], people: [...] }`, images as `{view, file}`) and re-stage the
image folders. Piece `id`s are stable (`log-###`, `lib-###`, gallery ids) — votes
key off them, so never renumber existing pieces.
