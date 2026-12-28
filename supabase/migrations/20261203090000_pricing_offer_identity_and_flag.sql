-- Re-applies the server-side 1st-order rule with the latest timestamp.
-- 20261202181500 was pushed to the live DB after 20261202190000 and silently
-- replaced this function, so the app showed ₹749 to users whose discount was
-- already used while create-payment-order charged ₹1,574.
-- Supersedes 20261202181500: keep that wording, but the offer must be decided
-- from the signed session identity and must stop after the one-time discount has
-- been claimed (otherwise the app shows ₹786 while the order is charged ₹1574).
-- Pricing shown to the app: identity from the session token, never from the
-- caller's parameter; no identity means no offer.
CREATE OR REPLACE FUNCTION public.get_pricing_plans_for_user(p_user_id TEXT DEFAULT NULL)
RETURNS TABLE (
    id TEXT,
    name TEXT,
    credits INTEGER,
    price TEXT,
    original_price TEXT,
    savings TEXT,
    gst_text TEXT,
    gst_val TEXT,
    amount_val TEXT,
    final_price TEXT,
    per_session_text TEXT,
    ideal_for TEXT,
    bullet_points JSONB,
    badge TEXT,
    ribbon TEXT,
    category TEXT,
    is_highlighted BOOLEAN,
    sort_order INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id TEXT := public.current_user_id();
  v_offer BOOLEAN := false;
BEGIN
  IF v_user_id IS NOT NULL THEN
    SELECT NOT coalesce(p.first_session_discount_used, false)
       AND NOT EXISTS (
         SELECT 1 FROM public.bookings b
          WHERE b.client_id = v_user_id
            AND coalesce(lower(b.status), '') <> 'cancelled'
       )
      INTO v_offer
      FROM public.user_profiles p
     WHERE p.user_id = v_user_id;

    v_offer := coalesce(v_offer, false);
  END IF;

  RETURN QUERY
  SELECT
      p.id,
      p.name,
      p.credits,
      CASE WHEN v_offer AND p.id = 'plan-ind-1' THEN '₹749' ELSE p.price END,
      CASE WHEN v_offer AND p.id = 'plan-ind-1' THEN '₹1,499' ELSE p.original_price END,
      CASE WHEN v_offer AND p.id = 'plan-ind-1' THEN '50% off for the 1st order' ELSE p.savings END,
      CASE WHEN v_offer AND p.id = 'plan-ind-1' THEN '₹749 + 5% GST' ELSE p.gst_text END,
      CASE WHEN v_offer AND p.id = 'plan-ind-1' THEN '₹37' ELSE p.gst_val END,
      CASE WHEN v_offer AND p.id = 'plan-ind-1' THEN '₹749' ELSE p.amount_val END,
      CASE WHEN v_offer AND p.id = 'plan-ind-1' THEN '₹786' ELSE p.final_price END,
      p.per_session_text,
      p.ideal_for,
      p.bullet_points,
      CASE WHEN v_offer AND p.id = 'plan-ind-1' THEN '1ST BOOKING 50% OFF' ELSE p.badge END,
      p.ribbon,
      p.category,
      p.is_highlighted,
      p.sort_order
  FROM public.pricing_plans p
  WHERE p.is_active = true
  ORDER BY p.sort_order ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_pricing_plans_for_user(TEXT) TO anon, authenticated;
