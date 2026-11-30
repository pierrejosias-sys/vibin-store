'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import catalogData from '../../lib/catalog-data.json'

const IMG_BASE = process.env.NEXT_PUBLIC_CATALOG_IMAGE_BASE || '/catalog'
const TURQ = '#2EC4A6'
const CREAM = '#F5F0E6'
const PIECES = catalogData.pieces || []
const PEOPLE = catalogData.people || []

const VOTE_META = {
  heart: { label: '❤️', name: 'Heart' },
  thumbs: { label: '👍', name: 'Keep' },
  pass: { label: 'Pass', name: 'Pass' },
}

function thumbSrc(piece) {
  const f = piece.images?.[0]?.file
  return f ? `${IMG_BASE}/thumb/${f}` : ''
}
function largeSrc(file) {
  return `${IMG_BASE}/large/${file}`
}
function peopleSrc(path) {
  return `${IMG_BASE}/people/${String(path).split('/').pop()}`
}

export default function AdminCatalogPage() {
  const [votes, setVotes] = useState([]) // [{piece_id, user_email, vote}]
  const [me, setMe] = useState('')
  const [tableMissing, setTableMissing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [theme, setTheme] = useState('All')
  const [view, setView] = useState('all') // all | picks | unvoted
  const [detail, setDetail] = useState(null) // piece object
  const [detailView, setDetailView] = useState(0)
  const [toast, setToast] = useState(null)

  useEffect(() => { fetchVotes() }, [])

  async function fetchVotes() {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/catalog/votes')
      const data = await res.json()
      if (res.ok) {
        setVotes(data.votes || [])
        setMe(data.me || '')
        setTableMissing(!!data.tableMissing)
      }
    } catch { /* page still renders without votes */ }
    setLoading(false)
  }

  function showToast(msg) {
    setToast(msg)
    setTimeout(() => setToast(null), 3000)
  }

  const myVotes = useMemo(() => {
    const m = new Map()
    for (const v of votes) if (v.user_email === me) m.set(v.piece_id, v.vote)
    return m
  }, [votes, me])

  const counts = useMemo(() => {
    const m = new Map()
    for (const v of votes) {
      if (!m.has(v.piece_id)) m.set(v.piece_id, { heart: 0, thumbs: 0, pass: 0 })
      m.get(v.piece_id)[v.vote] = (m.get(v.piece_id)[v.vote] || 0) + 1
    }
    return m
  }, [votes])

  async function castVote(piece, vote) {
    const current = myVotes.get(piece.id)
    const next = current === vote ? null : vote // tap again to clear
    // optimistic
    setVotes(prev => {
      const rest = prev.filter(v => !(v.piece_id === piece.id && v.user_email === me))
      return next ? [...rest, { piece_id: piece.id, user_email: me, vote: next }] : rest
    })
    try {
      const res = await fetch('/api/admin/catalog/votes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ piece_id: piece.id, vote: next }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        showToast(data.error || 'Vote failed — try again')
        fetchVotes()
      }
    } catch {
      showToast('Vote failed — check connection')
      fetchVotes()
    }
  }

  const categories = useMemo(() => ['All', ...new Set(PIECES.map(p => p.category).filter(Boolean))], [])
  const themes = useMemo(() => ['All', ...new Set(PIECES.flatMap(p => p.themes || []))], [])

  const score = p => {
    const c = counts.get(p.id) || { heart: 0, thumbs: 0, pass: 0 }
    return c.heart * 2 + c.thumbs - c.pass
  }

  const filtered = useMemo(() => {
    let list = PIECES.filter(p =>
      (category === 'All' || p.category === category) &&
      (theme === 'All' || (p.themes || []).includes(theme)) &&
      (!search || p.name.toLowerCase().includes(search.toLowerCase()) ||
        (p.type || '').toLowerCase().includes(search.toLowerCase()))
    )
    if (view === 'picks') list = list.filter(p => score(p) > 0).sort((a, b) => score(b) - score(a))
    if (view === 'unvoted') list = list.filter(p => !myVotes.has(p.id))
    return list
  }, [category, theme, search, view, counts, myVotes])

  const chip = (active) => ({
    background: active ? TURQ : '#111', color: active ? '#000' : '#aaa',
    border: `1px solid ${active ? TURQ : '#2a2a2a'}`, borderRadius: '999px',
    padding: '6px 14px', fontSize: '12px', cursor: 'pointer', whiteSpace: 'nowrap',
    fontWeight: active ? '700' : '400',
  })

  function VoteButtons({ piece, big }) {
    const mine = myVotes.get(piece.id)
    const c = counts.get(piece.id) || { heart: 0, thumbs: 0, pass: 0 }
    return (
      <div style={{ display: 'flex', gap: '6px' }} onClick={e => e.stopPropagation()}>
        {Object.keys(VOTE_META).map(v => (
          <button key={v} onClick={() => castVote(piece, v)} title={VOTE_META[v].name}
            style={{
              background: mine === v ? TURQ : '#161616', color: mine === v ? '#000' : '#ccc',
              border: `1px solid ${mine === v ? TURQ : '#2a2a2a'}`, borderRadius: '8px',
              padding: big ? '10px 18px' : '6px 10px', fontSize: big ? '15px' : '13px',
              cursor: 'pointer', fontWeight: mine === v ? '700' : '400',
            }}>
            {VOTE_META[v].label}{c[v] ? ` ${c[v]}` : ''}
          </button>
        ))}
      </div>
    )
  }

  return (
    <div style={{ minHeight: '100vh', background: '#0a0a0a', color: CREAM, fontFamily: 'JetBrains Mono, monospace' }}>
      {toast && (
        <div style={{ position: 'fixed', bottom: '24px', right: '24px', background: '#01696f', color: '#fff', padding: '12px 20px', borderRadius: '8px', fontSize: '13px', zIndex: 9999, boxShadow: '0 4px 20px rgba(0,0,0,0.4)' }}>
          {toast}
        </div>
      )}

      {/* Header */}
      <div style={{ borderBottom: '1px solid #1e1e1e', padding: '20px 32px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <Link href="/admin" style={{ color: '#666', textDecoration: 'none', fontSize: '13px' }}>← Admin</Link>
          <span style={{ color: '#333' }}>/</span>
          <span style={{ fontSize: '14px', fontWeight: '600' }}>Catalog</span>
          <span style={{ fontSize: '11px', color: TURQ, letterSpacing: '0.1em' }}>EST. 2019 · INTERNAL</span>
        </div>
        <span style={{ fontSize: '12px', color: '#666' }}>{me}</span>
      </div>

      <div style={{ maxWidth: '1300px', margin: '0 auto', padding: '32px' }}>
        <h1 style={{ fontSize: '34px', margin: '0 0 4px', letterSpacing: '0.02em' }}>VIBIN. INTERNAL CATALOG</h1>
        <p style={{ color: '#888', fontSize: '13px', margin: '0 0 24px' }}>
          Every concept, one bench. Vote ❤️ / 👍 / Pass — votes save to your admin account.
        </p>

        {tableMissing && (
          <div style={{ background: '#2a1d00', border: '1px solid #8a6d00', borderRadius: '10px', padding: '14px 18px', marginBottom: '20px', fontSize: '13px', color: '#ffd54d' }}>
            ⚠️ Voting table not created yet — apply <b>supabase/migrations/20261129120000_catalog_votes.sql</b> in Supabase to turn voting on. Browsing works now.
          </div>
        )}

        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '24px' }}>
          {[
            { label: 'Pieces', value: PIECES.length },
            { label: 'Photos', value: catalogData.total_images || PIECES.reduce((n, p) => n + (p.images?.length || 0), 0) },
            { label: 'Your votes', value: myVotes.size },
            { label: 'Still on the bench', value: PIECES.length - myVotes.size },
          ].map(s => (
            <div key={s.label} style={{ background: '#111', border: '1px solid #1e1e1e', borderRadius: '10px', padding: '20px' }}>
              <div style={{ fontSize: '24px', fontWeight: '700', color: '#fff', marginBottom: '4px' }}>{s.value}</div>
              <div style={{ fontSize: '11px', color: '#666', letterSpacing: '0.1em', textTransform: 'uppercase' }}>{s.label}</div>
            </div>
          ))}
        </div>

        {/* View toggle + search */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '14px', flexWrap: 'wrap' }}>
          {[['all', 'All pieces'], ['picks', '★ Picks'], ['unvoted', 'Not voted yet']].map(([v, label]) => (
            <button key={v} onClick={() => setView(v)} style={chip(view === v)}>{label}</button>
          ))}
        </div>
        <input type="text" placeholder="Search pieces..." value={search} onChange={e => setSearch(e.target.value)}
          style={{ width: '100%', background: '#111', border: '1px solid #1e1e1e', borderRadius: '8px', padding: '10px 16px', color: CREAM, fontSize: '13px', outline: 'none', boxSizing: 'border-box', marginBottom: '14px' }} />
        <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '8px', marginBottom: '6px' }}>
          {categories.map(c => <button key={c} onClick={() => setCategory(c)} style={chip(category === c)}>{c}</button>)}
        </div>
        <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '8px', marginBottom: '20px' }}>
          {themes.map(t => <button key={t} onClick={() => setTheme(t)} style={chip(theme === t)}>{t === 'All' ? 'All collections' : t}</button>)}
        </div>

        {/* Grid */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: '60px', color: '#555', fontSize: '13px', letterSpacing: '0.1em' }}>LOADING CATALOG...</div>
        ) : filtered.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px', color: '#888', fontSize: '14px' }}>No pieces match.</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '18px' }}>
            {filtered.map(piece => (
              <div key={piece.id} onClick={() => { setDetail(piece); setDetailView(0) }}
                style={{ background: '#111', border: '1px solid #1e1e1e', borderRadius: '12px', overflow: 'hidden', cursor: 'pointer' }}>
                <img src={thumbSrc(piece)} alt={piece.name} loading="lazy"
                  style={{ width: '100%', aspectRatio: '4/3', objectFit: 'cover', display: 'block', background: '#1a1a1a' }} />
                <div style={{ padding: '14px' }}>
                  <div style={{ fontSize: '14px', fontWeight: '700', marginBottom: '4px' }}>{piece.name}</div>
                  <div style={{ fontSize: '11px', color: TURQ, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '10px' }}>
                    {piece.category}{piece.price ? ` · ${piece.price}` : ''}
                  </div>
                  <VoteButtons piece={piece} />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ON PEOPLE */}
        {PEOPLE.length > 0 && (
          <div style={{ marginTop: '56px' }}>
            <h2 style={{ fontSize: '26px', margin: '0 0 6px' }}>ON PEOPLE</h2>
            <p style={{ color: '#888', fontSize: '13px', margin: '0 0 20px' }}>The pieces on our people — every background, every street.</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '18px' }}>
              {PEOPLE.map((ph, i) => {
                const piece = PIECES.find(p => p.name === ph.piece)
                return (
                  <div key={i} onClick={() => piece && (setDetail(piece), setDetailView(0))}
                    style={{ background: '#111', border: '1px solid #1e1e1e', borderRadius: '12px', overflow: 'hidden', cursor: piece ? 'pointer' : 'default' }}>
                    <img src={peopleSrc(ph.path)} alt={ph.piece} loading="lazy"
                      style={{ width: '100%', aspectRatio: '4/5', objectFit: 'cover', display: 'block', background: '#1a1a1a' }} />
                    <div style={{ padding: '14px' }}>
                      <div style={{ fontSize: '14px', fontWeight: '700' }}>{ph.piece}</div>
                      <div style={{ fontSize: '12px', color: '#888' }}>{ph.model}</div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Detail modal */}
      {detail && (
        <div onClick={() => setDetail(null)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 9998, overflowY: 'auto', padding: '32px 16px' }}>
          <div onClick={e => e.stopPropagation()}
            style={{ maxWidth: '860px', margin: '0 auto', background: '#111', border: '1px solid #2a2a2a', borderRadius: '14px', padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
              <div>
                <div style={{ fontSize: '22px', fontWeight: '700' }}>{detail.name}</div>
                <div style={{ fontSize: '12px', color: TURQ, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  {detail.type || detail.category}{detail.price ? ` · ${detail.price}` : ''}{detail.date ? ` · ${detail.date}` : ''}
                </div>
              </div>
              <button onClick={() => setDetail(null)}
                style={{ background: '#1a1a1a', color: '#ccc', border: '1px solid #2a2a2a', borderRadius: '8px', padding: '8px 14px', cursor: 'pointer', fontSize: '13px' }}>✕ Close</button>
            </div>
            {detail.images?.[detailView] && (
              <img src={largeSrc(detail.images[detailView].file)} alt={detail.name}
                style={{ width: '100%', borderRadius: '10px', display: 'block', background: '#1a1a1a', marginBottom: '12px' }} />
            )}
            {detail.images?.length > 1 && (
              <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
                {detail.images.map((im, i) => (
                  <button key={i} onClick={() => setDetailView(i)} style={chip(detailView === i)}>
                    {im.view || `Photo ${i + 1}`}
                  </button>
                ))}
              </div>
            )}
            {detail.colorway && <p style={{ fontSize: '13px', color: '#ccc', margin: '0 0 8px' }}><b style={{ color: CREAM }}>Colorway:</b> {detail.colorway}</p>}
            {detail.graphic && <p style={{ fontSize: '13px', color: '#ccc', margin: '0 0 8px' }}><b style={{ color: CREAM }}>Graphic:</b> {detail.graphic}</p>}
            {detail.why && <p style={{ fontSize: '13px', color: '#999', margin: '0 0 16px' }}>{detail.why}</p>}
            <VoteButtons piece={detail} big />
          </div>
        </div>
      )}
    </div>
  )
}
