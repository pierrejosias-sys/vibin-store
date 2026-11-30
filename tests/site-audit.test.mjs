import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { unsubscribeFromBrevo } from '../app/lib/brevo.mjs'

// Adapted from stale PR #47's site-audit tests. The shop-filter/category-count
// parts are superseded on main by app/lib/shop-filters.mjs, and the Miami-copy
// assertion was dropped (the about page was deliberately rewritten later).
// What remains guards the pieces recovered from #47: Mailchimp removal, the
// waitlist unsubscribe path, and the dead /support email link.

const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p] })
const appFiles = walk('app').filter(f => /\.(js|mjs)$/.test(f))

test('no Mailchimp left in app code', () => {
  for (const f of appFiles) {
    const s = readFileSync(f, 'utf8')
    assert.ok(!/mailchimp/i.test(s) || f.includes('unsubscribe'), f)
  }
  assert.ok(!existsSync('app/api/mailchimp'))
  assert.ok(existsSync('app/api/waitlist/unsubscribe/route.js'))
})

test('login unsubscribe posts to the waitlist route, not Mailchimp', () => {
  const s = readFileSync('app/login/page.js', 'utf8')
  assert.ok(s.includes('/api/waitlist/unsubscribe'))
  assert.ok(!s.includes('/api/mailchimp'))
})

test('notify emails link to a real page (/contact, not the dead /support)', () => {
  const s = readFileSync('app/api/notify/route.js', 'utf8')
  assert.ok(!s.includes('vibinapparel.com/support'))
  assert.ok(existsSync('app/contact/page.js'))
  assert.ok(!existsSync('app/support'))
})

test('brevo unsubscribe: no key = skip; blocklists one contact', async () => {
  assert.deepEqual(await unsubscribeFromBrevo('a@b.co', { env: {} }), { skipped: true })
  let call
  const r = await unsubscribeFromBrevo('a@b.co', { env: { BREVO_API_KEY: 'k' }, fetchImpl: async (u, o) => { call = { u, o }; return { ok: true, status: 204 } } })
  assert.deepEqual(r, { ok: true })
  assert.match(call.u, /contacts\/a%40b\.co$/)
  assert.equal(call.o.method, 'PUT')
  assert.deepEqual(JSON.parse(call.o.body), { emailBlacklisted: true })
})
