import { buildMeta } from '../../lib/seo'
import { cookies } from 'next/headers'
import { createClient } from '@supabase/supabase-js'
import { getDropState, getDropInventory, serverNow } from '../../lib/drops'
import { accessPhase, EARLY_ACCESS_COOKIE } from '../../lib/early-access.mjs'
import { isValidEarlyAccessToken } from '../../lib/waitlist.mjs'
import { DROP_01, DROP01_CAP_COPY, DROP01_NUMBERED_CLAIM_LIVE } from '../../lib/drop-public.mjs'
import { windowLabelShort } from '../../lib/drop-copy.mjs'

async function hasEarlyAccess() {
  const accessCookie = (await cookies()).get(EARLY_ACCESS_COOKIE)?.value
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!accessCookie || !url || !key) return false
  return isValidEarlyAccessToken(createClient(url, key, { auth: { persistSession: false } }), accessCookie)
}
import DropClient from '../DropClient'

export const dynamic = 'force-dynamic'

export const metadata = buildMeta({
  title: 'Drop 01: The Foundation — Vibin Apparel',
  description: `Drop 01: The Foundation. Foundation Tee and Snapback pre-order ${windowLabelShort(DROP_01)}${DROP_01.datePublic ? ' (ET)' : ''}.${DROP01_NUMBERED_CLAIM_LIVE ? ` ${DROP01_CAP_COPY}` : ''}`,
  path: '/drop/01',
  // Existing Foundation Tee product shot (no hoodie). /og-drop01.jpg never existed in /public (404 live).
  image: '/drop01/tee-shgdd-front.webp'
})

export default async function Drop01Page() {
  let drop = await getDropState('d01')
  const now = serverNow()
  const raw = accessPhase(drop, now)
  // During the early-access hour, waitlist members (valid cookie) shop as if open.
  const early = raw === 'early' && await hasEarlyAccess()
  const phase = raw === 'early' ? (early ? 'open' : 'upcoming') : raw
  if (phase === 'open') drop = await getDropInventory(drop)
  return <DropClient drop={drop} phase={phase} earlyAccess={early} serverNow={now} />
}
