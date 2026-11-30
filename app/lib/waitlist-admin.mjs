/**
 * Admin waitlist view — pure helpers (unit-tested in tests/waitlist-admin.test.mjs).
 * The /api/admin/waitlist route reads waitlist_signups with the service role;
 * these helpers decide which columns to ask for and how rows are presented.
 * early_access_token is a bearer credential (one early checkout) — it is never
 * included in the JSON list. The CSV export (signupsToCsv in early-access.mjs)
 * includes early-access links on purpose and stays behind requireAdmin().
 */

// Columns safe to show in the admin list. ambassador_code is added separately:
// it only exists once the ambassador invite-codes migration (PR #98) is applied.
export const WAITLIST_LIST_COLUMNS = [
  'id', 'email', 'first_name', 'sources', 'styles', 'consent_email',
  'utm_source', 'utm_campaign', 'utm_medium',
  'synced_to', 'synced_at', 'token_used_at', 'created_at',
]

// Columns the Marketing CSV needs (signupsToCsv reads these fields).
export const WAITLIST_CSV_COLUMNS = [
  'email', 'first_name', 'sources', 'styles', 'consent_email',
  'utm_source', 'utm_campaign', 'utm_medium',
  'early_access_token', 'created_at', 'synced_at',
]

/** True when a PostgREST error means the table isn't there yet (migration not applied). */
export function isMissingTableError(error) {
  return /waitlist_signups|does not exist|schema cache/i.test(error?.message || '')
}

/** True when a PostgREST error means a selected column doesn't exist yet. */
export function isMissingColumnError(error, column) {
  const msg = error?.message || ''
  return msg.includes(column) && /column|schema cache/i.test(msg)
}

/** Shape one waitlist_signups row for the admin JSON list (no token, no lock fields). */
export function shapeSignup(row) {
  if (!row) return null
  return {
    id: row.id,
    email: row.email,
    firstName: row.first_name || null,
    sources: Array.isArray(row.sources) ? row.sources : [],
    styles: Array.isArray(row.styles) ? row.styles : [],
    consentEmail: !!row.consent_email,
    utmSource: row.utm_source || null,
    utmCampaign: row.utm_campaign || null,
    utmMedium: row.utm_medium || null,
    ambassadorCode: row.ambassador_code || null,
    syncedTo: row.synced_to || null,
    syncedAt: row.synced_at || null,
    tokenUsed: !!row.token_used_at,
    createdAt: row.created_at,
  }
}

/** Headline counts for the admin waitlist page. */
export function summarizeWaitlist(rows) {
  const list = rows || []
  const now = Date.now()
  const weekAgo = now - 7 * 24 * 60 * 60 * 1000
  return {
    total: list.length,
    last7Days: list.filter(r => r.created_at && new Date(r.created_at).getTime() >= weekAgo).length,
    consented: list.filter(r => r.consent_email).length,
    synced: list.filter(r => r.synced_at).length,
    tokenUsed: list.filter(r => r.token_used_at).length,
  }
}
