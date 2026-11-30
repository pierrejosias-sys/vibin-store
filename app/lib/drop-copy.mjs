/**
 * Wording for the Drop 01 pre-order window, shared by the promo bar and the home page.
 * Pure (no DB/env), unit-tested in tests/home-helpers.test.mjs.
 * phase: 'upcoming' | 'open' | 'closed' | 'tba', or null when the clock is not known yet (server render).
 * The null line is true in every phase, so the first paint never claims something that is not so.
 *
 * datePublic: while a drop's datePublic is false (launch pushed back, no new date — Josias, Nov 29,
 * 2026), no helper prints a date: labels read "Coming soon" and countdowns stay off. Drops without
 * the flag are treated as public, so the dated wording returns the moment the flag flips to true.
 */
import { formatET } from './drop-window.mjs'

const ET = 'America/New_York'
// Intl can put a narrow no-break space before AM/PM; normalise it so the text is plain ASCII spacing.
const etPart = (iso, opts) => new Date(iso).toLocaleString('en-US', { timeZone: ET, ...opts }).replace(/\u202f/g, ' ')

const datePublic = drop => drop?.datePublic !== false

/** "Jan 14": the opening day in Eastern time. "Coming soon" while the date is not public. */
export function openDateShort(drop) {
  if (!datePublic(drop)) return 'Coming soon'
  return drop?.opensAt ? etPart(drop.opensAt, { month: 'short', day: 'numeric' }) : ''
}

/** "Jan 14 to 17" (or "Jan 30 to Feb 2"): the pre-order dates, for page descriptions. */
export function windowLabelShort(drop) {
  if (!datePublic(drop)) return 'Coming soon'
  if (!drop?.opensAt) return ''
  const start = etPart(drop.opensAt, { month: 'short', day: 'numeric' })
  if (!drop.closesAt) return start
  const sameMonth = etPart(drop.opensAt, { month: 'short' }) === etPart(drop.closesAt, { month: 'short' })
  return `${start} to ${etPart(drop.closesAt, sameMonth ? { day: 'numeric' } : { month: 'short', day: 'numeric' })}`
}

/** "Thu Jan 14, 6:00–7:00 PM ET": the waitlist hour, from the early-access and public-open times. */
export function earlyAccessLabel(drop) {
  if (!datePublic(drop)) return 'when Drop 01 opens'
  if (!drop?.earlyAccessAt || !drop?.opensAt) return ''
  const day = etPart(drop.earlyAccessAt, { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '')
  const [from, fromHalf] = etPart(drop.earlyAccessAt, { hour: 'numeric', minute: '2-digit' }).split(' ')
  const [to, toHalf] = etPart(drop.opensAt, { hour: 'numeric', minute: '2-digit' }).split(' ')
  return `${day}, ${fromHalf === toHalf ? from : `${from} ${fromHalf}`}–${to} ${toHalf} ET`
}

/** One line for the promo bar. */
export function dropPromoLine(drop, phase) {
  if (phase === 'open') return `${drop.shortName} pre-order is open${datePublic(drop) && drop.closesAt ? ` · closes ${formatET(drop.closesAt)}` : ''}`
  if (phase === 'closed') return `${drop.shortName} pre-order is closed`
  if (!datePublic(drop)) return `${drop.shortName} · Coming soon`
  if (phase === 'upcoming') return `${drop.shortName} pre-order opens ${formatET(drop.opensAt)}`
  return `${drop.shortName} · The Foundation`
}

/** Copy for the home page countdown block. */
export function dropBlockCopy(drop, phase) {
  if (phase === 'open') {
    return {
      eyebrow: datePublic(drop) ? `Pre-order is open · closes ${formatET(drop.closesAt)}` : 'Pre-order is open',
      body: `The Foundation is open for pre-order.${drop.shipsBy ? ` Pieces ship by ${drop.shipsBy}.` : ''}`,
      cta: { label: 'Shop Drop 01 →', href: '/drop/01' },
      counting: datePublic(drop) ? 'Closes in' : null,
    }
  }
  if (phase === 'closed') {
    return {
      eyebrow: 'Pre-order closed',
      body: `Drop 01 pre-orders are closed${drop.shipsBy ? ` and pieces ship by ${drop.shipsBy}` : ''}. Join the list to hear about the next drop first.`,
      cta: { label: 'Join the list →', href: '#email-signup' },
      counting: null,
    }
  }
  return {
    eyebrow: !datePublic(drop) ? 'Coming soon' : phase === 'upcoming' ? `Pre-order opens · ${formatET(drop.opensAt)}` : 'Drop 01 · The Foundation',
    body: 'Drop 01: The Foundation. Join the list for early access: members get a private link one hour before everyone else.',
    cta: { label: 'Get Early Access →', href: '#email-signup' },
    counting: datePublic(drop) && phase === 'upcoming' ? 'Opens in' : null,
  }
}

/** Checkout error while regular products are locked until the shop opens with the drop. */
export function shopLockedError(drop, opensAt) {
  return datePublic(drop)
    ? `The shop opens ${formatET(opensAt)}. Your bag is saved until then.`
    : "Drop 01 is coming soon — pre-orders aren't open yet. Your bag is saved until then."
}

/** Checkout error when a Drop 01 cart hits the waitlist hour without a valid private link. */
export function earlyAccessError(drop) {
  return datePublic(drop)
    ? 'Drop 01 is in waitlist early access. Your private link is missing, invalid, already used, or in use in another checkout. Everyone can pre-order at 7:00 PM ET.'
    : 'Drop 01 is in waitlist early access. Your private link is missing, invalid, already used, or in use in another checkout. Everyone can pre-order when Drop 01 opens.'
}

/** Splits a millisecond gap into countdown parts (never negative). */
export function countdownParts(ms) {
  const s = Math.max(0, Math.floor(ms / 1000))
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 }
}
