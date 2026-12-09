import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { STRIPE_SESSION_MINUTES } from '../../lib/drops'
import {
  resolveDropItems, claimDropPieces, releasePieces,
  pieceIdsToMetadata,
} from '../../lib/pieces'
import { resolveCatalogItems, sanitizeItem } from '../../lib/pricing'
import { getSessionUser } from '../../lib/admin-auth'
import { shippingFor, FREE_SHIPPING_LABEL } from '../../lib/shipping'
import { DROPS } from '../../lib/drops'
import { DROP_01 } from '../../lib/drop-public.mjs'
import { shopLockedError, earlyAccessError } from '../../lib/drop-copy.mjs'
import { DROP_CATALOG, enforceDropCatalog, shipsInTwoPackages, TWO_PACKAGES_NOTE } from '../../lib/drop-catalog.mjs'
import { serverNow, storeOpen } from '../../lib/drop-window.mjs'
import { cookies } from 'next/headers'
import { EARLY_ACCESS_COOKIE, accessPhase } from '../../lib/early-access.mjs'
import { lockEarlyAccessToken, attachEarlyAccessLock, releaseEarlyAccessLock } from '../../lib/waitlist.mjs'
import { siteOrigin } from '../../lib/site-origin.mjs'

// Clients are created per request so the build doesn't need secrets
// (preview environments may not have Stripe/Supabase keys configured).
// Service role key — runs server-side and needs to bypass RLS.
function getClients() {
  return {
    stripe: new Stripe(process.env.STRIPE_SECRET_KEY),
    supabase: createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY),
  }
}

export async function POST(request) {
  const { stripe, supabase } = getClients()
  let pieceIds = []
  let earlyLockToken = null, lockAttached = false
  try {
    const body = await request.json()
    const { email, ambassadorCode } = body
    // Never trust a client-sent userId — derive it from the verified session cookie.
    const sessionUser = await getSessionUser()
    const userId = sessionUser?.id || null

    if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) {
      return Response.json({ error: 'Your cart is empty.' }, { status: 400 })
    }
    // Client prices/names are discarded; resolve*Items() fill them from the DB.
    const items = body.items.map(sanitizeItem)

    const { error: catalogError, status: catalogStatus } = await resolveCatalogItems(supabase, items)
    if (catalogError) return Response.json({ error: catalogError }, { status: catalogStatus || 400 })

    // Drop-window catalog items (Foundation Tee, Snapback): same window + pre-order rules.
    const dropIdsForCatalog = Object.keys(DROP_CATALOG)
    const { data: windowDrops, error: windowErr } = await supabase.from('drops')
      .select('id, name, release_at, closes_at').in('id', dropIdsForCatalog)
    if (windowErr) throw new Error(windowErr.message)
    const shipsBy = Object.fromEntries(dropIdsForCatalog.map(id => [id, DROPS[id]?.shipsBy || null]))

    // Waitlist early-access hour: only a valid, unused, unlocked private link may check out.
    // The link is atomically locked to this checkout (released on session expiry / after the lock TTL).
    const now = serverNow()
    const d01 = (windowDrops || []).find(d => d.id === 'd01')
    // Code date wins over a stale future DB row (go-live Dec 8, 2026): use the earlier release time.
    const releaseAt = d01?.release_at && new Date(d01.release_at) < new Date(DROPS.d01.releaseAt) ? d01.release_at : DROPS.d01.releaseAt
    const phaseNow = d01 ? accessPhase({ earlyAccessAt: DROPS.d01.earlyAccessAt, releaseAt, closesAt: d01.closes_at }, now) : 'tba'
    const touchesDrop = items.some(i => (i.drop && i.style) || DROP_CATALOG.d01.some(c => Number(i.id) === c.productId))
    // Regular products are locked until the store opens with Drop 01's public open (Josias, Nov 18).
    const storeOpensAt = releaseAt
    const hasRegular = items.some(i => !(i.drop && i.style) && !DROP_CATALOG.d01.some(c => Number(i.id) === c.productId))
    if (hasRegular && !storeOpen(storeOpensAt, now)) {
      return Response.json({ error: shopLockedError(DROP_01, storeOpensAt) }, { status: 409 })
    }
    let earlyAccessGranted = false
    if (phaseNow === 'early' && touchesDrop) {
      earlyLockToken = (await cookies()).get(EARLY_ACCESS_COOKIE)?.value || null
      earlyAccessGranted = await lockEarlyAccessToken(supabase, earlyLockToken, now)
      if (!earlyAccessGranted) {
        earlyLockToken = null
        return Response.json({ error: earlyAccessError(DROP_01) }, { status: 403 })
      }
    }
    // Code opensAt wins over a stale future DB row in the catalog gate too (same earlier-of rule as phaseNow).
    const adjustedWindowDrops = (windowDrops || []).map(d => {
      const codeReleaseAt = DROPS[d.id]?.releaseAt
      return codeReleaseAt && (!d.release_at || new Date(codeReleaseAt) < new Date(d.release_at))
        ? { ...d, release_at: codeReleaseAt }
        : d
    })
    const { error: windowError, status: windowStatus, preorderItems } = enforceDropCatalog(items, adjustedWindowDrops, { now, shipsBy, earlyAccessGranted, earlyAccessAt: { d01: DROPS.d01.earlyAccessAt } })
    if (windowError) return Response.json({ error: windowError }, { status: windowStatus || 400 })

    // Numbered drop items: validate, price server-side, and hold pieces before payment.
    const { dropItems, error: dropError, status: dropStatus } = await resolveDropItems(supabase, items, { earlyAccessGranted })
    if ((dropItems?.length || preorderItems.length) && body.preorderAck !== true) {
      return Response.json({ error: 'Please confirm you understand this is a pre-order.' }, { status: 400 })
    }
    if (dropError) return Response.json({ error: dropError }, { status: dropStatus || 400 })
    if (dropItems.length) {
      const claim = await claimDropPieces(supabase, dropItems)
      if (claim.soldOut) {
        return Response.json(
          { error: `Sold out: ${claim.soldOut.name} (${claim.soldOut.size}). Update your cart and try again.`, soldOut: claim.soldOut },
          { status: 409 }
        )
      }
      pieceIds = claim.pieceIds
    }

    const total = items.reduce((sum, i) => sum + i.price * i.qty, 0)

    // Create order record in Supabase first so we have an orderId
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .insert({
        customer_email: email,
        user_id: userId || null,
        items,
        total,
        status: 'pending',
        ambassador_code: ambassadorCode || null,
      })
      .select('id')
      .single()

    if (orderError) throw new Error(orderError.message)

    const lineItems = items.map(item => ({
      price_data: {
        currency: 'usd',
        // Prices are pre-tax; Stripe Tax adds the customer's local rate on top.
        tax_behavior: 'exclusive',
        product_data: {
          // General tangible goods (apparel) — explicit so tax calc never
          // depends on the Dashboard default tax code.
          tax_code: 'txcd_99999999',
          name: item.name,
          description: item.preorder
            ? `Pre-order${item.shipsBy ? ` · Ships by ${item.shipsBy}` : ''} · Size ${item.size}`
            : `${item.color} / ${item.size}`,
        },
        unit_amount: Math.round(item.price * 100),
      },
      quantity: item.qty,
    }))

    // Shipping computed server-side from config ($8 flat, free at FREE_SHIPPING_THRESHOLD+).
    const shippingAmount = shippingFor(total)

    // Hoodie (Printful) + tee/snapback (in-house) ship separately: say so on Stripe's page and receipt.
    const twoPackages = shipsInTwoPackages(items)

    const session = await stripe.checkout.sessions.create({
      ...(twoPackages ? {
        custom_text: { submit: { message: TWO_PACKAGES_NOTE } },
        payment_intent_data: { description: `Vibin Apparel order #${order.id}. ${TWO_PACKAGES_NOTE}` },
      } : {}),
      payment_method_types: ['card'],
      allow_promotion_codes: true,
      // Smart tax: Stripe Tax calculates from the shipping address collected
      // below (Josias, Dec 8, 2026 — always charge tax). Requires Stripe Tax
      // set up in Dashboard (origin address + registrations).
      automatic_tax: { enabled: true },
      // Needed for Printful fulfillment (US only) and for tax calculation.
      shipping_address_collection: { allowed_countries: ['US'] },
      line_items: lineItems,
      shipping_options: [{
        shipping_rate_data: {
          type: 'fixed_amount',
          display_name: shippingAmount === 0 ? `Free shipping (orders ${FREE_SHIPPING_LABEL}+)` : 'Standard shipping',
          fixed_amount: { amount: Math.round(shippingAmount * 100), currency: 'usd' },
          tax_behavior: 'exclusive',
          tax_code: 'txcd_92010001', // Shipping
          delivery_estimate: {
            minimum: { unit: 'business_day', value: 5 },
            maximum: { unit: 'business_day', value: 8 },
          },
        },
      }],
      mode: 'payment',
      success_url: `${siteOrigin(request)}/checkout?success=true&order=${order.id}`,
      cancel_url: `${siteOrigin(request)}/cart`,
      customer_email: email,
      // Stripe minimum is 30 minutes; piece holds last slightly longer (PIECE_HOLD_MINUTES).
      ...(pieceIds.length || earlyLockToken ? { expires_at: Math.floor(Date.now() / 1000) + STRIPE_SESSION_MINUTES * 60 } : {}),
      metadata: {
        orderId: String(order.id),
        ambassadorCode: ambassadorCode || '',
        shipping: String(shippingAmount),
        ...(twoPackages ? { packages: '2' } : {}),
        items: JSON.stringify(items.map(i => ({ id: i.id, name: i.name, qty: i.qty }))),
        ...pieceIdsToMetadata(pieceIds),
        // Marked used by the webhook on checkout.session.completed (one early checkout per token).
        ...(earlyLockToken ? { earlyAccessToken: earlyLockToken } : {}),
      },
    })

    if (earlyLockToken) {
      lockAttached = true // the session exists now; the lock stays until it expires/completes or the TTL passes
      await attachEarlyAccessLock(supabase, earlyLockToken, session.id)
    }

    if (pieceIds.length) {
      const { error: attachError } = await supabase.rpc('attach_piece_session', {
        p_piece_ids: pieceIds, p_session_id: session.id, p_order_id: String(order.id),
      })
      if (attachError) console.error('attach_piece_session failed:', attachError.message)
    }

    return Response.json({ sessionId: session.id, url: session.url })
  } catch (error) {
    // Don't strand held pieces if anything after the claim failed.
    if (pieceIds.length) await releasePieces(supabase, pieceIds)
    console.error('Checkout error:', error.message)
    return Response.json({ error: error.message }, { status: 500 })
  } finally {
    // Any exit before the Stripe session exists frees the private link for another try.
    if (earlyLockToken && !lockAttached) await releaseEarlyAccessLock(supabase, earlyLockToken, null)
  }
}
