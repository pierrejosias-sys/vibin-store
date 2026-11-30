import { createClient } from '@supabase/supabase-js'
import { requireAdmin, forbidden, ADMIN_RESPONSE_HEADERS } from '../../../lib/admin-auth'

export const dynamic = 'force-dynamic'

// Service role bypasses RLS — every handler must check requireAdmin() first.
// The payout tables are locked to the service role (see the payout RLS
// lockdown migration); the admin UI reads/writes them only through here.
function serviceClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
}

function json(body, status = 200) {
  return Response.json(body, { status, headers: ADMIN_RESPONSE_HEADERS })
}

// GET ?view=summary|batches|commissions|batchPayouts&batchId=<uuid>|pendingVerifications
export async function GET(request) {
  if (!(await requireAdmin())) return forbidden()
  const supabase = serviceClient()
  const p = new URL(request.url).searchParams
  const view = p.get('view') || 'summary'

  if (view === 'summary') {
    const { data, error } = await supabase
      .from('ambassador_commission_summary')
      .select('*')
      .order('total_commission_earned', { ascending: false })
    if (error) return json({ error: error.message }, 500)
    return json({ summary: data || [] })
  }

  if (view === 'batches') {
    const { data, error } = await supabase
      .from('ambassador_payout_batches')
      .select('*')
      .order('created_at', { ascending: false })
    if (error) return json({ error: error.message }, 500)
    return json({ batches: data || [] })
  }

  if (view === 'commissions') {
    const { data, error } = await supabase
      .from('ambassador_commissions')
      .select('*, ambassadors(name, ambassador_id, email)')
      .order('created_at', { ascending: false })
      .limit(200)
    if (error) return json({ error: error.message }, 500)
    return json({ commissions: data || [] })
  }

  if (view === 'batchPayouts') {
    const batchId = p.get('batchId')
    if (!batchId) return json({ error: 'Missing batchId' }, 400)
    const { data, error } = await supabase
      .from('ambassador_payouts')
      .select('*, ambassador_payout_items(count)')
      .eq('batch_id', batchId)
      .order('gross_amount', { ascending: false })
    if (error) return json({ error: error.message }, 500)
    return json({ payouts: data || [] })
  }

  if (view === 'pendingVerifications') {
    const { count, error } = await supabase
      .from('verification_requests')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'pending')
    if (error) return json({ error: error.message }, 500)
    return json({ count: count || 0 })
  }

  return json({ error: 'Bad view' }, 400)
}

const ACTIONS = ['createBatch', 'lockBatch', 'markPaid', 'approveCommission', 'cancelCommission']

// POST { action, ... } -> one payout mutation (see ACTIONS)
export async function POST(request) {
  if (!(await requireAdmin())) return forbidden()
  const supabase = serviceClient()
  const body = await request.json().catch(() => ({}))
  const { action } = body
  if (!ACTIONS.includes(action)) return json({ error: 'Bad action' }, 400)

  if (action === 'createBatch') {
    const { data, error } = await supabase.rpc('create_ambassador_payout_batch', {
      p_period_start: body.period_start || null,
      p_period_end: body.period_end || null,
      p_notes: body.notes || null,
    })
    if (error) return json({ error: error.message }, 500)
    return json({ ok: true, batchId: data })
  }

  if (action === 'lockBatch') {
    if (!body.id) return json({ error: 'Missing batch id' }, 400)
    const { error } = await supabase
      .from('ambassador_payout_batches')
      .update({ status: 'locked', locked_at: new Date().toISOString() })
      .eq('id', body.id)
    if (error) return json({ error: error.message }, 500)
    return json({ ok: true })
  }

  if (action === 'markPaid') {
    if (!body.payoutId) return json({ error: 'Missing payout id' }, 400)
    const { error } = await supabase.rpc('mark_ambassador_payout_paid', {
      p_payout_id: body.payoutId,
      p_payout_reference: body.reference || null,
      p_notes: body.notes || null,
    })
    if (error) return json({ error: error.message }, 500)
    return json({ ok: true })
  }

  if (action === 'approveCommission') {
    if (!body.id) return json({ error: 'Missing commission id' }, 400)
    const now = new Date().toISOString()
    const { error } = await supabase
      .from('ambassador_commissions')
      .update({ status: 'payable', approved_at: now, payable_at: now })
      .eq('id', body.id)
      .in('status', ['pending', 'approved'])
    if (error) return json({ error: error.message }, 500)
    return json({ ok: true })
  }

  // cancelCommission
  if (!body.id) return json({ error: 'Missing commission id' }, 400)
  const { error } = await supabase
    .from('ambassador_commissions')
    .update({ status: 'cancelled' })
    .eq('id', body.id)
    .not('status', 'eq', 'paid')
  if (error) return json({ error: error.message }, 500)
  return json({ ok: true })
}
