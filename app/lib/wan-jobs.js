import { createClient } from '@supabase/supabase-js'

// Per-user build history for the Wan admin panel.
//
// Every job started from /admin/wan is recorded in public.wan_jobs against
// the admin who started it (see supabase/migrations/20261129220000_wan_jobs.sql).
// The build list and result/thumb downloads are then scoped:
//   * the superuser (Josias) sees and can download ALL builds
//   * every other admin sees and can download only their OWN builds
// Builds that predate this table have no row, so only the superuser sees them.
//
// Superuser emails come from WAN_SUPERUSER_EMAILS (comma/whitespace separated);
// when unset, Josias's admin email is the default. Set the env var in Vercel
// if his admin login ever changes.

const DEFAULT_SUPERUSERS = ['josiaspierre783+muse@gmail.com']

export function wanSuperusers() {
  const raw = process.env.WAN_SUPERUSER_EMAILS || ''
  const list = raw.split(/[\s,]+/).map((s) => s.trim().toLowerCase()).filter(Boolean)
  return list.length ? list : DEFAULT_SUPERUSERS
}

export function isWanSuperuser(email) {
  return wanSuperusers().includes(String(email || '').toLowerCase())
}

// Service role bypasses RLS — every caller must check requireAdmin() first.
function serviceClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
}

function tableMissing(error) {
  return /wan_jobs|does not exist|schema cache/i.test(error?.message || '')
}

// Record who started a job. Best-effort: if the migration hasn't been
// applied yet, the job still runs — it just won't appear in anyone's
// scoped history (superuser still sees it via the unfiltered list).
export async function recordWanJob(jobId, email) {
  if (!jobId || !email) return
  try {
    await serviceClient()
      .from('wan_jobs')
      .upsert({ job_id: String(jobId), user_email: String(email).toLowerCase() }, { onConflict: 'job_id' })
  } catch { /* history is best-effort */ }
}

// Set of job ids owned by this admin, or null when the table is missing
// (callers fail closed for non-superusers in that case).
export async function ownedWanJobIds(email) {
  const { data, error } = await serviceClient()
    .from('wan_jobs')
    .select('job_id')
    .eq('user_email', String(email || '').toLowerCase())
  if (error) {
    if (tableMissing(error)) return null
    throw new Error(error.message)
  }
  return new Set((data || []).map((r) => r.job_id))
}

// May this admin view/download this build?
export async function canAccessWanJob(email, jobId) {
  if (isWanSuperuser(email)) return true
  const owned = await ownedWanJobIds(email)
  if (owned === null) return false // table missing: fail closed
  return owned.has(String(jobId))
}
