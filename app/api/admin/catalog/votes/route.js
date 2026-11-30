import { createClient } from '@supabase/supabase-js'
import { requireAdmin, forbidden, ADMIN_RESPONSE_HEADERS } from '../../../../lib/admin-auth'

export const dynamic = 'force-dynamic'

// Service role bypasses RLS — every handler must check requireAdmin() first.
// Vote rows are keyed by the server-verified admin email, never client input.
function serviceClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
}

function json(body, status = 200) {
  return Response.json(body, { status, headers: ADMIN_RESPONSE_HEADERS })
}

const VOTES = ['heart', 'thumbs', 'pass']

function tableMissing(error) {
  return /catalog_votes|does not exist|schema cache/i.test(error?.message || '')
}

// GET all votes (small admin team — aggregates are computed client-side) + caller identity.
export async function GET() {
  const admin = await requireAdmin()
  if (!admin) return forbidden()
  const supabase = serviceClient()
  const { data, error } = await supabase
    .from('catalog_votes')
    .select('piece_id, user_email, vote, updated_at')
    .order('updated_at', { ascending: true })

  if (error) {
    // Migration not applied yet — page renders with a notice instead of crashing.
    if (tableMissing(error)) return json({ votes: [], me: admin.email, tableMissing: true })
    return json({ error: error.message }, 500)
  }
  return json({ votes: data || [], me: admin.email })
}

// POST { piece_id, vote } — vote is 'heart' | 'thumbs' | 'pass', or null to clear.
export async function POST(request) {
  const admin = await requireAdmin()
  if (!admin) return forbidden()

  let body
  try { body = await request.json() } catch { return json({ error: 'Invalid JSON' }, 400) }
  const pieceId = String(body?.piece_id || '').trim()
  const vote = body?.vote ?? null
  if (!pieceId) return json({ error: 'piece_id required' }, 400)
  if (vote !== null && !VOTES.includes(vote)) return json({ error: 'vote must be heart, thumbs, pass, or null' }, 400)

  const supabase = serviceClient()
  const email = String(admin.email || '').toLowerCase()

  if (vote === null) {
    const { error } = await supabase
      .from('catalog_votes')
      .delete()
      .eq('piece_id', pieceId)
      .eq('user_email', email)
    if (error) {
      if (tableMissing(error)) return json({ error: 'catalog_votes table not created yet — apply the migration first' }, 503)
      return json({ error: error.message }, 500)
    }
    return json({ ok: true, piece_id: pieceId, vote: null })
  }

  const { error } = await supabase
    .from('catalog_votes')
    .upsert(
      { piece_id: pieceId, user_email: email, vote, updated_at: new Date().toISOString() },
      { onConflict: 'piece_id,user_email' }
    )
  if (error) {
    if (tableMissing(error)) return json({ error: 'catalog_votes table not created yet — apply the migration first' }, 503)
    return json({ error: error.message }, 500)
  }
  return json({ ok: true, piece_id: pieceId, vote })
}
