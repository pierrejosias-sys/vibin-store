import { requireAdmin, forbidden } from '../../../../lib/admin-auth'
import { wanJson } from '../../../../lib/wan-relay'

export const dynamic = 'force-dynamic'

// Live connection status for the top of /admin/wan, checked server-side:
//   relay      — the Mac relay answered at all (via MAC_RELAY_URL, the
//                Tailscale Funnel URL)
//   drawthings — Draw Things' HTTP API is on (relay pings it at /)
//   comfyui    — ComfyUI is up (relay pings /system_stats); null when the
//                relay is an older build without the /status endpoint
//
// How: GET {MAC_RELAY_URL}/status with the x-relay-key header (relay
// builds from Nov 29, 2026 onward). Older relays don't have /status, so
// fall back to GET /health — any HTTP answer means the relay is up, and
// 200 vs 503 tells us whether Draw Things is reachable.

async function ping(path) {
  const base = (process.env.MAC_RELAY_URL || '').replace(/\/+$/, '')
  const key = process.env.RELAY_KEY || ''
  if (!base || !key) return { configured: false }
  try {
    const res = await fetch(base + path, {
      headers: { 'x-relay-key': key },
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    })
    return { configured: true, status: res.status, body: await res.json().catch(() => null) }
  } catch {
    return { configured: true, status: 0, body: null } // unreachable / timed out
  }
}

export async function GET() {
  const admin = await requireAdmin()
  if (!admin) return forbidden()

  const s = await ping('/status')
  if (!s.configured) return wanJson({ relay: false, drawthings: false, comfyui: null, configured: false })
  if (s.status === 200 && s.body && typeof s.body.drawthings === 'boolean') {
    return wanJson({ relay: true, drawthings: s.body.drawthings, comfyui: !!s.body.comfyui, configured: true })
  }
  if (s.status === 0) return wanJson({ relay: false, drawthings: false, comfyui: null, configured: true })

  // Older relay without /status — fall back to /health.
  const h = await ping('/health')
  if (h.status === 0) return wanJson({ relay: false, drawthings: false, comfyui: null, configured: true })
  return wanJson({ relay: true, drawthings: h.status === 200, comfyui: null, configured: true })
}
