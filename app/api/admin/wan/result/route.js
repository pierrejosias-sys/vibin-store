import { requireAdmin, forbidden } from '../../../../lib/admin-auth'
import { wanJson, relay } from '../../../../lib/wan-relay'
import { canAccessWanJob } from '../../../../lib/wan-jobs'

export const dynamic = 'force-dynamic'

// Streams the finished video or image from the Mac to the browser.
// Scoped: admins can only download their own builds (superuser: all).
export async function GET(request) {
  const admin = await requireAdmin()
  if (!admin) return forbidden()
  const q = new URL(request.url).searchParams
  const id = q.get('id')
  const dl = q.get('dl') === '1'
  if (!id) return wanJson({ error: 'Missing id.' }, 400)
  if (!(await canAccessWanJob(admin.email, id))) return forbidden()
  const res = await relay(`/jobs/${encodeURIComponent(id)}/result`)
  const type = res.headers.get('content-type') || 'video/mp4'
  const ext = type.startsWith('image/png') ? 'png' : 'mp4'
  return new Response(res.body, {
    status: res.status,
    headers: {
      'content-type': type,
      'content-disposition': `${dl ? 'attachment' : 'inline'}; filename="wan-${id}.${ext}"`,
      'cache-control': 'private, no-store',
    },
  })
}
