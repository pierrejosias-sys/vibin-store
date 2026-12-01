import { requireAdmin, forbidden } from '../../../../lib/admin-auth'
import { wanJson } from '../../../../lib/wan-relay'

export const dynamic = 'force-dynamic'

// The Wan panel inside the admin has no password of its own — the admin
// login is the gate. This route only exists so the copied Wan UI can ask
// "am I signed in?" the same way it did on vibin-wan.vercel.app.
export async function GET() {
  const admin = await requireAdmin()
  if (!admin) return forbidden()
  return wanJson({ authed: true })
}

// Kept for UI compatibility; there is no password to check here.
export async function POST() {
  const admin = await requireAdmin()
  if (!admin) return forbidden()
  return wanJson({ ok: true })
}

export async function DELETE() {
  const admin = await requireAdmin()
  if (!admin) return forbidden()
  return wanJson({ ok: true })
}
