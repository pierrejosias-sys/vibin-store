'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'

// Admin: Drop 01 waitlist / early-access sign-ups (waitlist_signups).
// /admin is gated by middleware + layout; the API checks admin again before
// reading with the service role. Early-access tokens are never shown here;
// the CSV export (with links) is admin-only.
export default function AdminWaitlist() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')

  useEffect(() => {
    fetch('/api/admin/waitlist', { cache: 'no-store' })
      .then(async res => {
        const body = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(body.error || `Error ${res.status}`)
        setData(body)
      })
      .catch(e => setError(e.message))
  }, [])

  const page = { minHeight: '100vh', background: '#0a0a0a', color: '#f6f1e7', padding: '40px 24px', fontFamily: 'Manrope, sans-serif' }
  const card = { border: '1px solid #2a2a2a', background: '#121212', padding: 16, marginBottom: 12 }
  const mono = { fontFamily: 'JetBrains Mono, monospace', fontSize: 12, letterSpacing: '.08em', textTransform: 'uppercase', color: '#9a9a9a' }
  const fmt = s => (s ? new Date(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—')

  const signups = useMemo(() => {
    const list = data?.signups || []
    const q = query.trim().toLowerCase()
    if (!q) return list
    return list.filter(s =>
      [s.email, s.firstName, s.utmCampaign, s.utmSource, s.ambassadorCode, ...(s.sources || []), ...(s.styles || [])]
        .filter(Boolean).join(' ').toLowerCase().includes(q)
    )
  }, [data, query])

  const summary = data?.summary

  return (
    <div style={page}>
      <div style={{ maxWidth: 1000, margin: '0 auto' }}>
        <Link href="/admin" style={{ ...mono, textDecoration: 'none' }}>← Admin</Link>
        <h1 style={{ fontFamily: 'Anton, sans-serif', fontSize: 40, margin: '12px 0 4px' }}>Waitlist</h1>
        <p style={{ color: '#9a9a9a', margin: '0 0 24px' }}>
          Drop 01 early-access sign-ups. Newest first. The CSV includes each person&apos;s early-access link — admin eyes only.
        </p>

        {error && <div style={{ ...card, color: '#f87171' }}>Couldn&apos;t load sign-ups: {error}</div>}
        {!data && !error && <div style={card}>Loading…</div>}
        {data?.tableMissing && (
          <div style={card}>The waitlist_signups table hasn&apos;t been applied yet, so there&apos;s nothing to show.</div>
        )}

        {data && !data.tableMissing && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 16 }}>
              {[
                ['Total sign-ups', summary?.total ?? data.total],
                ['Last 7 days', summary?.last7Days ?? 0],
                ['Email consent', summary?.consented ?? 0],
                ['Synced to Brevo', summary?.synced ?? 0],
                ['Early access used', summary?.tokenUsed ?? 0],
              ].map(([label, value]) => (
                <div key={label} style={card}>
                  <div style={{ fontSize: 26, fontWeight: 700 }}>{value}</div>
                  <div style={mono}>{label}</div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search email, campaign, source, style…"
                style={{ flex: '1 1 260px', background: '#121212', border: '1px solid #2a2a2a', color: '#f6f1e7', padding: '10px 12px', fontSize: 14 }}
              />
              <a
                href="/api/admin/waitlist?format=csv"
                style={{ background: '#f6f1e7', color: '#0a0a0a', padding: '10px 16px', fontSize: 13, fontWeight: 700, textDecoration: 'none' }}
              >
                Download CSV
              </a>
            </div>

            {signups.length === 0 ? (
              <div style={card}>{data.total === 0 ? 'No sign-ups yet.' : 'No sign-ups match that search.'}</div>
            ) : (
              <div style={{ ...card, padding: 0, overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={mono}>
                      <th style={{ textAlign: 'left', padding: '12px 16px' }}>Email</th>
                      <th style={{ textAlign: 'left', padding: '12px 8px' }}>Name</th>
                      <th style={{ textAlign: 'left', padding: '12px 8px' }}>Source</th>
                      <th style={{ textAlign: 'left', padding: '12px 8px' }}>Campaign</th>
                      <th style={{ textAlign: 'left', padding: '12px 8px' }}>Styles</th>
                      <th style={{ textAlign: 'left', padding: '12px 8px' }}>Code</th>
                      <th style={{ textAlign: 'right', padding: '12px 16px' }}>Joined</th>
                    </tr>
                  </thead>
                  <tbody>
                    {signups.map(s => (
                      <tr key={s.id} style={{ borderTop: '1px solid #2a2a2a' }}>
                        <td style={{ padding: '8px 16px' }}>
                          {s.email}
                          <div style={{ ...mono, textTransform: 'none', letterSpacing: 0 }}>
                            {s.consentEmail ? 'consent ✓' : 'no consent'}{s.syncedAt ? ` · synced ${fmt(s.syncedAt)}` : ''}{s.tokenUsed ? ' · early access used' : ''}
                          </div>
                        </td>
                        <td style={{ padding: '8px' }}>{s.firstName || '—'}</td>
                        <td style={{ padding: '8px', color: '#9a9a9a' }}>{(s.sources || []).join(', ') || '—'}</td>
                        <td style={{ padding: '8px', color: '#9a9a9a' }}>{s.utmCampaign || '—'}</td>
                        <td style={{ padding: '8px', color: '#9a9a9a' }}>{(s.styles || []).join(', ') || '—'}</td>
                        <td style={{ padding: '8px', color: '#9a9a9a' }}>{s.ambassadorCode || '—'}</td>
                        <td style={{ padding: '8px 16px', textAlign: 'right', color: '#9a9a9a', whiteSpace: 'nowrap' }}>{fmt(s.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
