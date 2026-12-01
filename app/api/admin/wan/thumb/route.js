import { requireAdmin, forbidden } from '../../../../lib/admin-auth'
import { wanJson, relay } from '../../../../lib/wan-relay'
import { canAccessWanJob } from '../../../../lib/wan-jobs'

export const dynamic = 'force-dynamic'

// First-frame thumbnail of a finished video.
// Scoped like result: own builds only (superuser: all).
export async function GET(request) {
  const admin = await requireAdmin()
  if (!admin) return forbidden()
  const id = new URL(request.url).searchParams.get('id')
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return wanJson({ error: 'Bad id.' }, 400)
  if (!(await canAccessWanJob(admin.email, id))) return forbidden()
  const res = await relay(`/builds/${id}/thumb`)
  return new Response(res.body, { status: res.status, headers: { 'content-type': res.headers.get('content-type') || 'image/jpeg', 'cache-control': 'private, max-age=86400' } })
}
