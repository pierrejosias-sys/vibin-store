import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseVariantMap, defaultVariantMap, hoodieChestPosition, LS17001_BLACK_VARIANTS, splitCart, normalizeSize, recipientFromSession, buildOrderPayload,
  decideFulfillment, isConfirmEnabled, CLAIM_STALE_MS, safeEqual, BRIEF_SLUGS, PRINTFUL_PRODUCTS,
} from '../app/lib/printful-core.mjs'

const MAP = { 'hd:S': 101, 'hd:M': 102, 'hd:L': 103, 'hd:XL': 104, 'hd:2XL': 105, 'hd:3X': 0 }
const HD = { drop: 'd01', style: 'hd', name: 'VOL 01 Hoodie' }

test('normalizeSize aliases', () => {
  assert.equal(normalizeSize('xxl'), '2X')
  assert.equal(normalizeSize('3XL'), '3X')
  assert.equal(normalizeSize(' m '), 'M')
})

test('parseVariantMap: numbers, objects, placeholders, errors', () => {
  const m = parseVariantMap(JSON.stringify({ ...MAP, 'HD:M': { variant_id: 48520, files: [{ type: 'front_dtf', url: 'https://x/y.png' }] } }))
  assert.deepEqual(m['hd:S'], { sync_variant_id: 101 })
  assert.deepEqual(m['hd:2X'], { sync_variant_id: 105 })
  assert.equal(m['hd:3X'], null)
  assert.equal(m['hd:M'].variant_id, 48520)
  assert.deepEqual(parseVariantMap(''), {})
  assert.throws(() => parseVariantMap('{bad'), /valid JSON/)
  assert.throws(() => parseVariantMap('{"nosize":1}'), /<product>:<size>/)
  assert.throws(() => parseVariantMap('{"1:S":"abc"}'), /must be a number/)
})

test('tee and snapback keys are ignored: in-house items are never routed', () => {
  const m = parseVariantMap({ '1:S': 5, 'vibin-classic-tee:M': 6, '10:OS': 7, 'hd:S': 8 })
  assert.deepEqual(Object.keys(m), ['hd:S'])
  const { podLines, manualLines } = splitCart([{ id: 1, size: 'S', qty: 1 }, { id: 10, size: 'OS', qty: 1 }], m)
  assert.equal(podLines.length, 0)
  assert.equal(manualLines.length, 2)
})

test('defaultVariantMap: LS17001 Black catalog variants with front DTF file, all sizes', () => {
  const m = defaultVariantMap({ PRINTFUL_HOODIE_FILE_URL: 'https://cdn/x.png' })
  assert.deepEqual(Object.keys(m), ['hd:S', 'hd:M', 'hd:L', 'hd:XL', 'hd:2X', 'hd:3X'])
  assert.equal(m['hd:M'].variant_id, 48520)
  assert.equal(m['hd:3X'].variant_id, LS17001_BLACK_VARIANTS['3X'])
  assert.equal(m['hd:S'].files.length, 1)
  assert.equal(m['hd:S'].files[0].type, 'front_dtf')
  assert.equal(m['hd:S'].files[0].url, 'https://cdn/x.png')
  assert.match(defaultVariantMap({})['hd:L'].files[0].url, /\/print\/d01-hd-chest-mark-2\.75in\.png$/)
  assert.deepEqual(defaultVariantMap({ PRINTFUL_HOODIE_FILE_POSITION: '{"top":0}' })['hd:L'].files[0].position, { top: 0 })
})

test('splitCart: hoodie all sizes, mixed cart, unmapped placeholder', () => {
  const map = parseVariantMap(MAP)
  const items = [
    { ...HD, id: 'd01-hd', size: 'S', qty: 1, price: 195 },
    { ...HD, id: 'd01-hd', size: 'XXL', qty: 2, price: 195 },
    { id: 10, name: 'Snapback', size: 'OS', qty: 1, price: 65 },
    { id: 'd01-cj', drop: 'd01', style: 'cj', size: 'M', qty: 1 },
    { ...HD, id: 'd01-hd', size: '3X', qty: 1, price: 195 },
    { id: 1, name: 'Foundation Tee', size: 'M', qty: 1, price: 85 },
  ]
  const { podLines, manualLines, unmapped } = splitCart(items, map)
  assert.deepEqual(podLines.map(l => l.variant.sync_variant_id), [101, 105])
  assert.equal(manualLines.length, 3)
  assert.equal(unmapped.length, 1)
  assert.equal(unmapped[0].size, '3X')
})

test('splitCart matches drop lines by style code, case-insensitive', () => {
  const map = parseVariantMap({ 'hd:L': 9 })
  const { podLines } = splitCart([{ id: 'd01-hd', drop: 'd01', style: 'HD', size: 'l', qty: 1 }], map)
  assert.equal(podLines[0].variant.sync_variant_id, 9)
})

test('recipientFromSession handles new and legacy Stripe shapes', () => {
  const addr = { line1: '1 Main St', line2: 'Apt 2', city: 'Jacksonville', state: 'FL', postal_code: '32202', country: 'US' }
  const r = recipientFromSession({ collected_information: { shipping_details: { name: 'J P', address: addr } }, customer_details: { email: 'a@b.co' } })
  assert.deepEqual(r, { name: 'J P', address1: '1 Main St', address2: 'Apt 2', city: 'Jacksonville', state_code: 'FL', country_code: 'US', zip: '32202', email: 'a@b.co' })
  assert.equal(recipientFromSession({ shipping_details: { name: 'X', address: addr } }).city, 'Jacksonville')
  assert.equal(recipientFromSession({}), null)
})

test('buildOrderPayload uses stable external ids', () => {
  const map = parseVariantMap(MAP)
  const { podLines } = splitCart([{ ...HD, id: 'd01-hd', size: 'M', qty: 2, price: 195, name: 'Hoodie' }], map)
  const p = buildOrderPayload({ orderId: 42, recipient: { name: 'x' }, podLines })
  assert.equal(p.external_id, 'vibin-42')
  assert.deepEqual(p.items[0], { external_id: 'vibin-42-1', quantity: 2, sync_variant_id: 102, retail_price: '195.00', name: 'Hoodie' })
})

test('decideFulfillment idempotency rules', () => {
  const now = Date.now()
  assert.equal(decideFulfillment({ printful_order_id: 5 }).action, 'skip')
  assert.equal(decideFulfillment({ fulfillment_status: null }).action, 'create')
  assert.equal(decideFulfillment({ fulfillment_status: 'printful_failed' }).action, 'create')
  assert.equal(decideFulfillment({ fulfillment_status: 'printful_draft' }).action, 'skip')
  assert.equal(decideFulfillment({ fulfillment_status: 'shipped' }).action, 'skip')
  assert.equal(decideFulfillment({ fulfillment_status: 'printful_needs_mapping' }).action, 'skip')
  assert.equal(decideFulfillment({ fulfillment_status: 'printful_submitting', printful_claimed_at: new Date(now - 1000).toISOString() }, now).action, 'skip')
  assert.equal(decideFulfillment({ fulfillment_status: 'printful_submitting', printful_claimed_at: new Date(now - CLAIM_STALE_MS - 1).toISOString() }, now).action, 'create')
  assert.equal(decideFulfillment(null).action, 'skip')
})

test('isConfirmEnabled defaults to draft', () => {
  assert.equal(isConfirmEnabled(undefined), false)
  assert.equal(isConfirmEnabled('1'), false)
  assert.equal(isConfirmEnabled('TRUE'), true)
})

test('safeEqual', () => {
  assert.equal(safeEqual('abc', 'abc'), true)
  assert.equal(safeEqual('abc', 'abd'), false)
  assert.equal(safeEqual('', ''), false)
  assert.equal(safeEqual(null, 'x'), false)
})

test('hoodie Printful payload carries no insert / packing-slip / QR data', () => {
  const map = defaultVariantMap({})
  const { podLines } = splitCart([{ drop: 'd01', style: 'hd', id: 'd01-hd', size: 'M', qty: 1, price: 195 }], map)
  const p = buildOrderPayload({ orderId: 7, recipient: { name: 'x' }, podLines })
  assert.deepEqual(Object.keys(p).sort(), ['external_id', 'items', 'recipient', 'shipping'])
  assert.doesNotMatch(JSON.stringify(p), /packing|gift|insert|qr|certificate/i)
  assert.deepEqual(p.items[0].files.map(f => f.type), ['front_dtf'])
})

test('default chest position matches Design placed canvas (left 2438, top 900, 825x210 on 3600x4800)', () => {
  assert.deepEqual(hoodieChestPosition({}), { area_width: 3600, area_height: 4800, width: 825, height: 210, top: 900, left: 2438, limit_to_print_area: true })
  assert.deepEqual(defaultVariantMap({})['hd:M'].files[0].position, hoodieChestPosition({}))
  const p = hoodieChestPosition({ PRINTFUL_HOODIE_AREA_W: '4500', PRINTFUL_HOODIE_AREA_H: '5400' })
  assert.equal(p.left, Math.round(2250 + 1050 - 412.5))
  assert.equal(p.area_height, 5400)
  const q = hoodieChestPosition({ PRINTFUL_HOODIE_AREA_W: '1800', PRINTFUL_HOODIE_AREA_H: '2400', PRINTFUL_HOODIE_AREA_DPI: '150' })
  assert.deepEqual([q.width, q.height, q.top, q.left], [413, 105, 450, 1219])
})

test('no back print in default hoodie file set', () => {
  assert.ok(!JSON.stringify(defaultVariantMap({})).includes('back_dtf'))
})

const BRIEF_MAP = {
  'cathedral-engraving-briefs:S': 201, 'cathedral-engraving-briefs:M': 202,
  'cathedral-engraving-briefs:XXL': 203,
  'duval-graffiti-tag-briefs:M': 211,
  'vice-checker-gradient-briefs:L': 0, // placeholder: id not configured yet
}

test('briefs are allow-listed by slug alongside the hoodie', () => {
  assert.deepEqual(BRIEF_SLUGS, ['cathedral-engraving-briefs', 'duval-graffiti-tag-briefs', 'vice-checker-gradient-briefs'])
  assert.deepEqual(PRINTFUL_PRODUCTS, ['hd', ...BRIEF_SLUGS])
})

test('parseVariantMap keeps brief slug keys (sync ids, XXL -> 2X) and still drops in-house keys', () => {
  const m = parseVariantMap({ ...BRIEF_MAP, 'vibin-classic-tee:M': 6, '10:OS': 7 })
  assert.deepEqual(m['cathedral-engraving-briefs:M'], { sync_variant_id: 202 })
  assert.deepEqual(m['cathedral-engraving-briefs:2X'], { sync_variant_id: 203 })
  assert.equal(m['vice-checker-gradient-briefs:L'], null)
  assert.equal(m['vibin-classic-tee:M'], undefined)
  assert.equal(m['10:OS'], undefined)
})

test('splitCart routes brief lines by slug to sync variant ids; tee stays manual', () => {
  const map = parseVariantMap(BRIEF_MAP)
  const items = [
    // Regular catalog line as stored on the order: numeric id + slug + size.
    { id: 41, slug: 'cathedral-engraving-briefs', name: 'Cathedral Engraving Briefs', size: 'M', qty: 1, price: 25 },
    { id: 41, slug: 'cathedral-engraving-briefs', name: 'Cathedral Engraving Briefs', size: 'XXL', qty: 1, price: 25 },
    { id: 42, slug: 'duval-graffiti-tag-briefs', name: 'Duval Graffiti Tag Briefs', size: 'm', qty: 2, price: 25 },
    { id: 1, slug: 'vibin-classic-tee', name: 'Foundation Tee', size: 'M', qty: 1, price: 85 },
  ]
  const { podLines, manualLines, unmapped } = splitCart(items, map)
  assert.deepEqual(podLines.map(l => l.variant.sync_variant_id), [202, 203, 211])
  assert.deepEqual(manualLines.map(i => i.slug), ['vibin-classic-tee'])
  assert.equal(unmapped.length, 0)
})

test('brief with no variant id is unmapped, never silently manual', () => {
  const brief = { id: 43, slug: 'vice-checker-gradient-briefs', name: 'Vice Checker Gradient Briefs', size: 'L', qty: 1, price: 25 }
  // Placeholder id in the map.
  let r = splitCart([brief], parseVariantMap(BRIEF_MAP))
  assert.equal(r.unmapped.length, 1)
  assert.equal(r.manualLines.length, 0)
  // Size missing from the map.
  r = splitCart([{ ...brief, size: 'S' }], parseVariantMap(BRIEF_MAP))
  assert.equal(r.unmapped.length, 1)
  // No map at all (PRINTFUL_VARIANT_MAP unset -> hoodie-only default map).
  r = splitCart([brief], defaultVariantMap({}))
  assert.equal(r.unmapped.length, 1)
  assert.equal(r.podLines.length, 0)
  assert.equal(r.manualLines.length, 0)
})

test('buildOrderPayload sends brief sync_variant_id at the $25 retail price', () => {
  const map = parseVariantMap(BRIEF_MAP)
  const { podLines } = splitCart(
    [{ id: 41, slug: 'cathedral-engraving-briefs', name: 'Cathedral Engraving Briefs', size: 'M', qty: 1, price: 25 }],
    map,
  )
  const p = buildOrderPayload({ orderId: 99, recipient: { name: 'x' }, podLines })
  assert.deepEqual(p.items[0], {
    external_id: 'vibin-99-1', quantity: 1, sync_variant_id: 202,
    retail_price: '25.00', name: 'Cathedral Engraving Briefs',
  })
})
