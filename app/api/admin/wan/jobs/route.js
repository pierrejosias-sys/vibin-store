import { requireAdmin, forbidden } from '../../../../lib/admin-auth'
import { wanJson, relay } from '../../../../lib/wan-relay'
import { recordWanJob, canAccessWanJob } from '../../../../lib/wan-jobs'

export const dynamic = 'force-dynamic'

// POST: start a video/image job on the Mac (recorded against the admin who
// started it, for per-user build history). GET ?id=...: check its status.
// GET without id: relay health check (the UI's "is my Mac connected?" dot).
export async function POST(request) {
  const admin = await requireAdmin()
  if (!admin) return forbidden()
  const body = await request.text()
  if (body.length > 4_000_000) return wanJson({ error: 'Photo too large.' }, 413)
  const res = await relay('/jobs', { method: 'POST', headers: { 'content-type': 'application/json' }, body })
  const text = await res.text()
  if (res.ok) {
    try {
      const d = JSON.parse(text)
      if (d.id) await recordWanJob(d.id, admin.email)
    } catch { /* non-JSON relay reply: pass through untouched */ }
  }
  return new Response(text, { status: res.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
}

export async function GET(request) {
  const admin = await requireAdmin()
  if (!admin) return forbidden()
  const url = new URL(request.url)
  const id = url.searchParams.get('id')
  if (id && !(await canAccessWanJob(admin.email, id))) return forbidden()
  const path = id ? `/jobs/${encodeURIComponent(id)}` : '/health'
  const res = await relay(path)
  return new Response(res.body, { status: res.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
}
