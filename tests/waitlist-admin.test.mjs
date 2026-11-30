import test from 'node:test'
import assert from 'node:assert/strict'
import {
  WAITLIST_LIST_COLUMNS,
  WAITLIST_CSV_COLUMNS,
  isMissingTableError,
  isMissingColumnError,
  shapeSignup,
  summarizeWaitlist,
} from '../app/lib/waitlist-admin.mjs'

test('list columns never include the early-access token or lock fields', () => {
  for (const col of ['early_access_token', 'token_used_session_id', 'locked_at', 'locked_session_id']) {
    assert.ok(!WAITLIST_LIST_COLUMNS.includes(col), `list columns must not include ${col}`)
  }
  // The CSV (Marketing export) does carry the token — signupsToCsv turns it into the link.
  assert.ok(WAITLIST_CSV_COLUMNS.includes('early_access_token'))
})

test('shapeSignup maps a row and drops sensitive fields', () => {
  const shaped = shapeSignup({
    id: 'abc',
    email: 'a@b.com',
    first_name: 'Jo',
    sources: ['d01-waitlist'],
    styles: ['cj'],
    consent_email: true,
    utm_source: 'ig',
    utm_campaign: 'launch',
    utm_medium: null,
    ambassador_code: 'NOVA',
    synced_to: 'brevo',
    synced_at: '2026-11-20T00:00:00Z',
    token_used_at: null,
    early_access_token: 'SECRET-TOKEN',
    locked_session_id: 'cs_123',
    created_at: '2026-11-19T00:00:00Z',
  })
  assert.equal(shaped.email, 'a@b.com')
  assert.equal(shaped.firstName, 'Jo')
  assert.equal(shaped.ambassadorCode, 'NOVA')
  assert.equal(shaped.tokenUsed, false)
  assert.ok(!('early_access_token' in shaped))
  assert.ok(!JSON.stringify(shaped).includes('SECRET-TOKEN'))
})

test('shapeSignup tolerates missing optional columns (pre-#98 rows)', () => {
  const shaped = shapeSignup({ id: 'x', email: 'c@d.com', created_at: '2026-11-01T00:00:00Z' })
  assert.equal(shaped.ambassadorCode, null)
  assert.deepEqual(shaped.sources, [])
  assert.equal(shaped.consentEmail, false)
})

test('missing table / column detection', () => {
  assert.ok(isMissingTableError({ message: 'relation "public.waitlist_signups" does not exist' }))
  assert.ok(isMissingTableError({ message: "Could not find the table 'public.waitlist_signups' in the schema cache" }))
  assert.ok(!isMissingTableError({ message: 'permission denied for table orders' }))
  assert.ok(isMissingColumnError({ message: 'column waitlist_signups.ambassador_code does not exist' }, 'ambassador_code'))
  assert.ok(!isMissingColumnError({ message: 'column waitlist_signups.ambassador_code does not exist' }, 'utm_source'))
  assert.ok(!isMissingColumnError(null, 'ambassador_code'))
})

test('summarizeWaitlist counts totals, recency, consent, sync, token use', () => {
  const now = new Date().toISOString()
  const old = '2020-01-01T00:00:00Z'
  const s = summarizeWaitlist([
    { created_at: now, consent_email: true, synced_at: now, token_used_at: null },
    { created_at: old, consent_email: false, synced_at: null, token_used_at: now },
    { created_at: now, consent_email: true, synced_at: null, token_used_at: null },
  ])
  assert.equal(s.total, 3)
  assert.equal(s.last7Days, 2)
  assert.equal(s.consented, 2)
  assert.equal(s.synced, 1)
  assert.equal(s.tokenUsed, 1)
  assert.deepEqual(summarizeWaitlist([]), { total: 0, last7Days: 0, consented: 0, synced: 0, tokenUsed: 0 })
})
