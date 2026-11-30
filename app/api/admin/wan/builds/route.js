import { requireAdmin, forbidden } from '../../../../lib/admin-auth'
import { wanJson, relay } from '../../../../lib/wan-relay'
import { isWanSuperuser, ownedWanJobIds } from '../../../../lib/wan-jobs'

export const dynamic = 'force-dynamic'

// Lists finished videos/images stored on the Mac, scoped per admin:
// the superuser sees every build; other admins see only their own.
export async function GET() {
  const admin = await requireAdmin()
  if (!admin) return forbidden()
  const res = await relay('/builds?limit=100')
  if (!res.ok || isWanSuperuser(admin.email)) {
    return new Response(res.body, { status: res.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
  }
  const data = await res.json().catch(() => null)
  if (!data || !Array.isArray(data.builds)) return wanJson({ error: 'Bad reply from the Mac relay.' }, 502)
  const owned = await ownedWanJobIds(admin.email)
  // Table missing (migration not applied yet): fail closed — show nothing
  // rather than leaking everyone else's history.
  const builds = owned === null ? [] : data.builds.filter((b) => owned.has(String(b.id)))
  return wanJson({ ...data, builds })
}
