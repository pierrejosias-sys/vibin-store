import { createClient } from '@supabase/supabase-js'
import { requireAdmin, forbidden, ADMIN_RESPONSE_HEADERS } from '../../../lib/admin-auth'
import { signupsToCsv } from '../../../lib/early-access.mjs'
import {
  WAITLIST_LIST_COLUMNS,
  WAITLIST_CSV_COLUMNS,
  isMissingTableError,
  isMissingColumnError,
  shapeSignup,
  summarizeWaitlist,
} from '../../../lib/waitlist-admin.mjs'

export const dynamic = 'force-dynamic'

// Service role bypasses RLS — every handler must check requireAdmin() first.
function serviceClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
}

function json(body, status = 200) {
  return Response.json(body, { status, headers: ADMIN_RESPONSE_HEADERS })
}

const LIMIT = 5000

async function fetchRows(supabase, columns) {
  return supabase
    .from('waitlist_signups')
    .select(columns.join(', '))
    .order('created_at', { ascending: false })
    .limit(LIMIT)
}

// GET /api/admin/waitlist            -> { total, summary, signups } (no early-access tokens)
// GET /api/admin/waitlist?format=csv -> Marketing CSV (includes early-access links)
export async function GET(request) {
  if (!(await requireAdmin())) return forbidden()
  const supabase = serviceClient()
  const format = new URL(request.url).searchParams.get('format')

  if (format === 'csv') {
    const { data, error } = await fetchRows(supabase, WAITLIST_CSV_COLUMNS)
    if (error) {
      if (isMissingTableError(error)) return json({ error: 'waitlist_signups table not applied yet' }, 503)
      return json({ error: error.message }, 500)
    }
    const csv = signupsToCsv(data || [])
    return new Response(csv, {
      headers: {
        ...ADMIN_RESPONSE_HEADERS,
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="vibin-waitlist.csv"',
      },
    })
  }

  // ambassador_code exists only after the invite-codes migration; ask for it,
  // and fall back to the core columns when the column isn't there yet.
  let { data, error } = await fetchRows(supabase, [...WAITLIST_LIST_COLUMNS, 'ambassador_code'])
  if (error && isMissingColumnError(error, 'ambassador_code')) {
    ;({ data, error } = await fetchRows(supabase, WAITLIST_LIST_COLUMNS))
  }
  if (error) {
    // Table may not exist until its migration is applied — show an empty list, not a crash.
    if (isMissingTableError(error)) return json({ total: 0, summary: summarizeWaitlist([]), signups: [], tableMissing: true })
    return json({ error: error.message }, 500)
  }
  const rows = data || []
  return json({ total: rows.length, summary: summarizeWaitlist(rows), signups: rows.map(shapeSignup) })
}
