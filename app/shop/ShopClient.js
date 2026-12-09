'use client'

import { useState } from 'react'
import Link from 'next/link'
import ProductThumb from '../components/ProductThumb'
import { productImage } from '../lib/product-image'
import { coverImage } from '../lib/product-extras.mjs'
import ComingSoonSignup from '../components/ComingSoonSignup'
import { colorSummary, comingSoonSections } from '../lib/coming-soon.mjs'
import { filterProducts, visibleFilters, productSubtitle, formatPrice } from '../lib/shop-filters.mjs'

/**
 * Shop grid + category chips. The products arrive already loaded from the server, so there is no
 * loading state: the tiles, the chip counts and the "N pieces" label are in the first paint.
 */
export default function ShopClient({ products, initialFilter = 'all', loadError = false, comingSoon = [] }) {
  const [active, setActive] = useState(initialFilter)
  const [showAll, setShowAll] = useState(false)
  const chips = visibleFilters(products)
  const filtered = filterProducts(products, active)
  const shown = showAll ? filtered : filtered.slice(0, 24)

  function choose(key) {
    setActive(key); setShowAll(false)
    // Keep the address in step with the chip so a refresh or a shared link lands on the same view.
    try { window.history.replaceState(null, '', key === 'all' ? '/shop' : `/shop?cat=${key}`) } catch {}
  }

  return (
    <main className="sp">
      <div className="sp-head">
        <div className="sp-eye">SS26 · Drop 01</div>
        <h1 className="sp-title">The Foundation</h1>
      </div>

      {!loadError && products.length > 0 && (
        <div className="sp-bar">
          <div className="sp-chips" role="group" aria-label="Filter by category">
            {chips.map(c => (
              <button key={c.key} type="button" className={`sp-chip${active === c.key ? ' on' : ''}`} aria-pressed={active === c.key} onClick={() => choose(c.key)}>
                {c.label}<span>{c.count}</span>
              </button>
            ))}
          </div>
          <div className="sp-count" aria-live="polite">{showAll || filtered.length <= 24 ? `${filtered.length} ${filtered.length === 1 ? 'piece' : 'pieces'}` : `Showing ${shown.length} of ${filtered.length} pieces`}</div>
        </div>
      )}

      <div className="sp-grid">
        {loadError ? (
          <div className="sp-empty">
            <p>We couldn&apos;t load the shop just now.</p>
            <p><Link href="/shop" className="sp-link">Try again</Link></p>
          </div>
        ) : products.length === 0 ? (
          <div className="sp-empty">
            <p>New pieces are on the way.</p>
            <p><Link href="/drop/01" className="sp-link">See Drop 01</Link></p>
          </div>
        ) : shown.length === 0 ? (
          <div className="sp-empty">
            <p>No pieces in this category yet.</p>
            <p><button type="button" className="sp-link" onClick={() => choose('all')}>View all pieces</button></p>
          </div>
        ) : (
          shown.map((p, i) => {
            const soldOut = p.in_stock === false
            const isNew = Array.isArray(p.tags) && p.tags.includes('new')
            const onSale = Number(p.compare_price) > Number(p.price)
            // No photo in the table: use the product's own gallery image (e.g. the lanyard mockup).
            const stored = productImage(p)
            const cover = stored ? null : coverImage(p)
            return (
              <Link key={p.id} href={`/product/${p.slug || p.id}`} prefetch={false} className={`sp-card${soldOut ? ' is-sold' : ''}`}>
                <div className="pt sp-photo">
                  <ProductThumb src={stored || cover?.src || null} fit={cover?.fit} background={cover?.background} name={p.name} alt="" sizes="(max-width: 700px) 50vw, (max-width: 1100px) 33vw, 25vw" priority={i < 2} />
                  {soldOut ? <span className="sp-tag sp-tag--out">Sold out</span> : isNew ? <span className="sp-tag">New</span> : null}
                </div>
                <div className="sp-meta">
                  <div className="sp-name">{p.name}</div>
                  <div className="sp-price">{onSale && <s>{formatPrice(p.compare_price)}</s>}{formatPrice(p.price)}</div>
                  <div className="sp-sub">{productSubtitle(p)}</div>
                </div>
              </Link>
            )
          })
        )}
      </div>

      {!showAll && filtered.length > 24 && (<div style={{ textAlign: 'center', padding: '8px 0 40px' }}><button type="button" className="sp-chip" onClick={() => setShowAll(true)}>Show all {filtered.length} pieces</button></div>)}
      {comingSoonSections(comingSoon).map(section => (
        <section key={section.id} className="sp-soon" aria-labelledby={`sp-soon-${section.id}`}>
          <div className="sp-head">
            <div className="sp-eye">{section.eyebrow}</div>
            <h2 id={`sp-soon-${section.id}`} className="sp-title">{section.title}</h2>
          </div>
          <div className="sp-grid">
            {section.items.map(p => (
              <div key={p.slug} className="sp-card sp-card--soon">
                <div className="pt sp-photo">
                  <ProductThumb src={p.image} name={p.name} alt={p.image ? `${p.name} (mockup)` : undefined} />
                  <span className="sp-tag">{p.imageLabel ? `Coming soon · ${p.imageLabel}` : 'Coming soon'}</span>
                </div>
                <div className="sp-meta">
                  <div className="sp-name">{p.name}</div>
                  {p.priceLabel ? <div className="sp-price">{p.priceLabel}</div> : null}
                  {colorSummary(p.colors) ? <div className="sp-sub">{colorSummary(p.colors)}</div> : null}
                  <p className="sp-desc">{p.description}</p>
                </div>
                <ComingSoonSignup slug={p.slug} name={p.name} />
              </div>
            ))}
          </div>
        </section>
      ))}
    </main>
  )
}
