/** Whole-dollar shelf prices (Dec 8, 2026 polish): display and Stripe charge use this same rounding, so they always match. Rounds up, never down. */
export function shelfPrice(value) {
  const n = Number(value)
  return Number.isFinite(n) ? Math.ceil(n) : n
}
export function displayName(name) {
  return String(name ?? '').replace(/\bWomens\b/g, "Women's").replace(/\bwomens\b/g, "women's")
}
