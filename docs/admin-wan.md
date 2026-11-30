# Admin Wan panel

The Wan 2.2 control page (previously the standalone vibin-wan.vercel.app
site, source `~/wan-relay/site` on Josias's Mac) copied into the store
admin at **/admin/wan** — same interface, no separate password. Being
signed into the admin is the only gate.

## How it works

- `app/admin/wan/page.js` — the Wan UI (markup + script copied from the
  standalone site; CSS scoped under `.wan-panel`). Its API calls go to
  `/api/admin/wan/*` instead of `/api/*`.
- `app/api/admin/wan/*` — login / jobs / builds / result / thumb routes.
  Each checks `requireAdmin()` (Supabase session + `profiles.is_admin` +
  optional `ADMIN_EMAILS` allowlist), then forwards to the Mac relay.
- `app/lib/wan-relay.js` — the relay forwarder. Attaches the
  `x-relay-key` header server-side; the key never reaches the browser.

The standalone site's password flow (`WAN_PASSWORD` + `wan_session`
cookie) is not used here. The old "Sign out" button goes back to /admin.

## Connection status bar

Top of the panel: three dots — **Relay**, **ComfyUI**, **Draw Things** —
refreshed every 30s from `GET /api/admin/wan/status` (admin-gated,
checked server-side so the relay key stays off the browser). How it
works: the route calls the relay's `GET /status` (with the
`x-relay-key` header), which pings Draw Things at `/` and ComfyUI at
`/system_stats` on the Mac. Older relays without `/status` fall back
to `/health` (relay + Draw Things only; ComfyUI shows grey/unknown).

**One-time Mac update for the ComfyUI light:** copy the `GET /status`
handler from `relay/server.js` in the downloadable bundle into
`~/wan-relay/server.js` on the Mac and restart the relay. Until then
the ComfyUI dot stays grey; Relay and Draw Things work either way.

## Per-user build history

Jobs started from the panel are recorded in `public.wan_jobs` against
the admin who started them (`app/lib/wan-jobs.js`):

- **Superuser** (Josias) sees and can download **all** builds, including
  ones made before this feature existed.
- **Other admins** see and can download **only their own** builds.
  Status polling, results, and thumbnails are scoped the same way.
- Superuser emails: `WAN_SUPERUSER_EMAILS` env var (comma/space
  separated); defaults to Josias's admin email when unset.
- If the migration hasn't been applied yet, non-superusers see an empty
  build list (fail closed) instead of everyone's history.

## Run it on your own computer

The panel's last card downloads `wan-local-runner.zip` from
`/api/admin/wan/runner` (admin-gated). The zip is built on the fly from
`app/api/admin/wan/runner/bundle-files.js` and contains the relay
(`relay/server.js`, `relay/local-site.mjs`), the website source
(`site/`), a README with full setup steps, and `.env.example`. It
contains **no secrets** — every key/password is an env var the runner
invents themselves. To refresh the bundle after changing the Mac code,
re-copy the files and re-encode them into `bundle-files.js`.

## Activation (Josias)

1. In the **vibin-store** Vercel project → Settings → Environment
   Variables, add (same values as the vibin-wan project):
   - `MAC_RELAY_URL` — the Tailscale Funnel URL of the Mac relay
   - `RELAY_KEY` — the relay shared secret
   - Optional: `WAN_SUPERUSER_EMAILS` — only if your admin login email
     is not the default (see `app/lib/wan-jobs.js`).
2. Apply `supabase/migrations/20261129220000_wan_jobs.sql` in the
   Supabase SQL editor (per-user build history).
3. Merge the PR (pushes to main auto-deploy).
4. Sign in at vibinapparel.com/admin/login → **Wan Studio** in the
   sidebar. The green dot confirms the Mac relay is reachable.

`WAN_PASSWORD` and `SESSION_SECRET` are NOT needed in this project.

## Notes

- Jobs started on the old standalone site won't auto-resume here
  (job resume uses per-site localStorage), but they still appear under
  "Previous builds" once finished.
- If the Wan UI changes on the Mac, re-copy `index.html` into
  `app/admin/wan/page.js` (keep the `/api/admin/wan/` paths).
