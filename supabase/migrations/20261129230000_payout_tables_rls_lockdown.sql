-- ═══════════════════════════════════════════════════════════════════
-- Ambassador payout tables RLS lockdown
-- NOT yet applied to production — Josias applies in the Supabase SQL editor.
--
-- ambassador_commissions, ambassador_payout_batches, ambassador_payouts and
-- ambassador_payout_items were created (20260616000002/3) with NO Row Level
-- Security, so anyone with the public anon key could read (and write) every
-- commission and payout row. The ambassador_commission_summary view is a
-- plain view (runs as owner), so it exposed the same money data even with
-- table RLS on. The two payout RPCs are SECURITY DEFINER with default
-- PUBLIC EXECUTE, so anon could create batches / mark payouts paid via
-- /rest/v1/rpc/.
--
-- After this migration (same pattern as order_refunds, 20261120120000):
--   • RLS enabled, NO policies for anon/authenticated: deny by default
--   • table + view grants revoked from PUBLIC/anon/authenticated
--   • payout RPCs executable by service_role only
-- The admin UI now goes through /api/admin/payouts (requireAdmin + service
-- role), the Stripe webhook uses the service role, and the commission
-- trigger runs as the table owner — none of them are affected.
-- ═══════════════════════════════════════════════════════════════════

ALTER TABLE public.ambassador_commissions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ambassador_payout_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ambassador_payouts        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ambassador_payout_items   ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.ambassador_commissions    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.ambassador_payout_batches FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.ambassador_payouts        FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.ambassador_payout_items   FROM PUBLIC, anon, authenticated;

GRANT ALL ON public.ambassador_commissions    TO service_role;
GRANT ALL ON public.ambassador_payout_batches TO service_role;
GRANT ALL ON public.ambassador_payouts        TO service_role;
GRANT ALL ON public.ambassador_payout_items   TO service_role;

-- Reporting view: owner-rights views bypass table RLS, so lock the view too.
-- security_invoker makes it obey the caller's RLS even if grants change later.
ALTER VIEW public.ambassador_commission_summary SET (security_invoker = true);
REVOKE ALL ON public.ambassador_commission_summary FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.ambassador_commission_summary TO service_role;

-- SECURITY DEFINER payout RPCs: service role only.
REVOKE ALL ON FUNCTION public.create_ambassador_payout_batch(date, date, text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_ambassador_payout_batch(date, date, text, text, uuid) TO service_role;

REVOKE ALL ON FUNCTION public.mark_ambassador_payout_paid(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_ambassador_payout_paid(uuid, text, text) TO service_role;

-- Trigger function: Postgres does not check EXECUTE when a trigger fires,
-- so revoking it from the Data API roles is safe (same as 20261120170001).
REVOKE ALL ON FUNCTION public.handle_order_commission_status_change() FROM PUBLIC, anon, authenticated;
