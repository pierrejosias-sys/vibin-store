// Server-side helpers for the Wan admin panel (/admin/wan).
//
// The Wan UI used to live on its own site (vibin-wan.vercel.app) behind a
// password. Inside the store admin, the admin login replaces that password:
// every /api/admin/wan/* route checks requireAdmin() first, then forwards to
// the relay on Josias's Mac with the secret key attached here, server-side.
//
// Env vars (set in Vercel for the vibin-store project — names only, never
// commit values):
//   MAC_RELAY_URL  — Tailscale Funnel URL of the Mac relay
//   RELAY_KEY      — shared secret the relay expects in the x-relay-key header

export function wanJson(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extraHeaders },
  })
}

// Forwards a request to the relay on the Mac, adding the secret key. Never throws.
export async function relay(path, init = {}) {
  const base = (process.env.MAC_RELAY_URL || '').replace(/\/+$/, '')
  const key = process.env.RELAY_KEY || ''
  if (!base || !key) return wanJson({ error: "The Mac relay isn't configured." }, 500)
  const opts = { ...init, headers: { ...(init.headers || {}), 'x-relay-key': key }, cache: 'no-store' }
  if (!path.endsWith('/result')) opts.signal = AbortSignal.timeout(20000)
  try {
    return await fetch(base + path, opts)
  } catch {
    return wanJson({ error: "Your Mac isn't reachable right now." }, 502)
  }
}
