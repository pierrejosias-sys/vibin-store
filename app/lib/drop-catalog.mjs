/**
 * Regular catalog products sold as part of a drop window (in-house, manual fulfillment —
 * they are NOT in PRINTFUL_VARIANT_MAP, so splitCart() keeps them as manual lines).
 * `styleCode` makes the product a NUMBERED drop style: at checkout every unit claims one of the style's 50
 * numbered pieces (claim_pieces), so the cap can't be bypassed through the product page or cart.
 * Pure helpers; unit-tested in tests/drop-catalog.test.mjs.
 */
import { dropPhase } from './drop-window.mjs'

export const DROP_CATALOG = {
  d01: [
    { productId: 1, slug: 'vibin-classic-tee', styleCode: 'te', name: 'Foundation Tee', price: 85, sizes: ['S', 'M', 'L', 'XL', '2X', '3X', '4X'],
      images: ['/drop01/tee-shgdd-front.webp'], square: '/drop01/tee-shgdd-front-square.webp' },
    { productId: 10, slug: 'vibin-snapback', styleCode: 'sb', name: 'Snapback', price: 65, sizes: ['OS'],
      images: ['/drop01/snapback-6089m-hero.webp', '/drop01/snapback-6089m-hero-flat.webp'] },
  ],
}

/**
 * Foundation Tee blanks per size (recovered from stale PR #61). The tee is a
 * numbered style claimed at checkout; these blanks are the in-house tee base
 * for the Drop 01 tee (SHGDD = garment-dyed cotton, SHGD = heavier-weight
 * garment-dyed base for extended sizes).
 */
export const TEE_BLANKS = {
  S: { blank: 'SHGDD' },
  M: { blank: 'SHGDD' },
  L: { blank: 'SHGDD' },
  XL: { blank: 'SHGDD' },
  '2X': { blank: 'SHGDD' },
  '3X': { blank: 'SHGDD' },
  '4X': { blank: 'SHGD' },
}

/** Human-readable size label: 2X/3X/4X are shown as 2XL/3XL/4XL. */
const SIZE_LABELS = { '2X': '2XL', '3X': '3XL', '4X': '4XL' }
export function sizeLabel(size) {
  return SIZE_LABELS[size] || size
}

/**
 * Colorways for numbered drop styles (VOL 01 Hoodie = Lane Seven LS17001).
 * Only `active` colors are shown, accepted at checkout and routed to Printful.
 * Inactive rows are kept (not deleted) so a colorway can be brought back by flipping the flag.
 */
export const DROP_STYLE_COLORS = {
  d01: {
    hd: [
      { name: 'Black', active: true, images: ['/drop01/hoodie-ls17001-black-front.webp'] },
      { name: 'Cream', active: false, images: ['/drop01/hoodie-ls17001-cream-front.webp'] }, // hidden 2026-10-23: Drop 01 hoodie is black only
    ],
  },
}

/** Active colorways for a drop style ([] when the style has no color config). */
export function activeStyleColors(dropId, styleCode) {
  return (DROP_STYLE_COLORS[dropId]?.[styleCode] || []).filter(c => c.active)
}

/**
 * True when `color` is an active colorway for the style. Styles without a color config accept any color
 * (they are single-color in-house items). Returns the canonical color name, or null if not allowed.
 */
export function allowedStyleColor(dropId, styleCode, color) {
  const all = DROP_STYLE_COLORS[dropId]?.[styleCode]
  if (!all) return typeof color === 'string' && color.trim() ? color.trim() : 'Black'
  const want = String(color ?? '').trim().toLowerCase()
  const hit = all.find(c => c.active && c.name.toLowerCase() === want)
  return hit ? hit.name : null
}

/** Product shots for numbered drop styles: images of active colorways only. */
export const DROP_STYLE_IMAGES = Object.fromEntries(Object.entries(DROP_STYLE_COLORS).map(([d, styles]) =>
  [d, Object.fromEntries(Object.entries(styles).map(([code, colors]) => [code, colors.filter(c => c.active).flatMap(c => c.images)]))]))

/** Numbered style codes that are sold through a catalog product (e.g. 'te', 'sb'). */
export function catalogStyleCodes(dropId) {
  return new Set((DROP_CATALOG[dropId] || []).map(e => e.styleCode).filter(Boolean))
}

/** True for a Drop 01 Foundation Tee / Snapback cart line (catalog id/slug, or an already-numbered line). */
export function isDrop01NumberedLine(item) {
  if (item?.drop && item?.style) return item.drop === 'd01' && catalogStyleCodes('d01').has(item.style)
  return dropCatalogEntry(item)?.dropId === 'd01' && !!dropCatalogEntry(item).entry.styleCode
}

export const TWO_PACKAGES_NOTE = 'Ships in two packages: your hoodie ships separately from your tee/snapback, so your order may arrive in two packages.'

/**
 * True when a cart mixes the print-on-demand hoodie (drop style 'hd') with an in-house
 * item (Foundation Tee / Snapback): those ship from different places.
 */
export function shipsInTwoPackages(items) {
  const list = Array.isArray(items) ? items : []
  const hasHoodie = list.some(i => i?.drop && i?.style === 'hd')
  const hasInHouse = list.some(i => (i?.drop ? catalogStyleCodes(i.drop).has(i.style) : !!dropCatalogEntry(i)))
  return hasHoodie && hasInHouse
}

/** Finds the drop entry for a resolved catalog item (numeric DB id) or slug. */
export function dropCatalogEntry(item) {
  for (const [dropId, entries] of Object.entries(DROP_CATALOG)) {
    const e = entries.find(x => Number(item?.id) === x.productId || (item?.slug && item.slug === x.slug))
    if (e) return { dropId, entry: e }
  }
  return null
}

/**
 * Enforces the drop window + sizes for catalog items that belong to a drop.
 * `drops` = [{ id, name, release_at, closes_at }]. Mutates matching items (preorder, shipsBy).
 * Returns { error, status } or { preorderItems }.
 */
export function enforceDropCatalog(items, drops, { now = Date.now(), shipsBy = {}, earlyAccessGranted = false, earlyAccessAt = {} } = {}) {
  const preorderItems = []
  for (const item of items) {
    if (item.drop && item.style) continue // numbered drop pieces are handled by resolveDropItems
    const hit = dropCatalogEntry(item)
    if (!hit) continue
    const drop = drops.find(d => d.id === hit.dropId)
    if (!drop) return { error: 'Unknown drop.', status: 400 }
    let phase = dropPhase(drop.release_at, drop.closes_at, now)
    // Waitlist early-access hour: holders of a locked private link shop as if open.
    const ea = earlyAccessAt[hit.dropId]
    if (phase === 'upcoming' && earlyAccessGranted && ea && now >= new Date(ea).getTime()) phase = 'open'
    if (phase === 'tba' || phase === 'upcoming') return { error: `${hit.entry.name} is part of ${drop.name} — the pre-order has not opened yet.`, status: 409 }
    if (phase === 'closed') return { error: `${drop.name} pre-order is closed.`, status: 409 }
    if (!hit.entry.sizes.includes(String(item.size))) return { error: `Pick a size for ${hit.entry.name}.`, status: 400 }
    item.preorder = true
    item.shipsBy = shipsBy[hit.dropId] || null
    item.drop_window = hit.dropId
    // Numbered style: hand the line to the numbered-piece flow (resolveDropItems + claim_pieces), so it is
    // priced from drop_styles and capped at the style's 50 numbers. No pieces seeded = not purchasable.
    if (hit.entry.styleCode) {
      item.drop = hit.dropId
      item.style = hit.entry.styleCode
    }
    preorderItems.push(item)
  }
  return { preorderItems }
}
