-- Backend RPC to return pricing plans with 50% off (₹749) on SINGLE SESSION (plan-ind-1)
-- exclusively for a user's 1st booking (0 non-cancelled bookings).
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
    v_has_prior_booking BOOLEAN := false;
BEGIN
    IF p_user_id IS NOT NULL AND length(trim(p_user_id)) > 0 THEN
        SELECT EXISTS (
            SELECT 1
            FROM public.bookings b
            WHERE b.client_id = p_user_id
              AND COALESCE(lower(b.status), '') <> 'cancelled'
        ) INTO v_has_prior_booking;
    END IF;

    RETURN QUERY
    SELECT
        p.id,
        p.name,
        p.credits,
        CASE WHEN p.id = 'plan-ind-1' AND NOT v_has_prior_booking THEN '₹749' ELSE p.price END AS price,
        CASE WHEN p.id = 'plan-ind-1' AND NOT v_has_prior_booking THEN '₹1,499' ELSE p.original_price END AS original_price,
        CASE WHEN p.id = 'plan-ind-1' AND NOT v_has_prior_booking THEN '50% off · 1st Booking' ELSE p.savings END AS savings,
        CASE WHEN p.id = 'plan-ind-1' AND NOT v_has_prior_booking THEN '₹749 + 5% GST' ELSE p.gst_text END AS gst_text,
        CASE WHEN p.id = 'plan-ind-1' AND NOT v_has_prior_booking THEN '₹37' ELSE p.gst_val END AS gst_val,
        CASE WHEN p.id = 'plan-ind-1' AND NOT v_has_prior_booking THEN '₹749' ELSE p.amount_val END AS amount_val,
        CASE WHEN p.id = 'plan-ind-1' AND NOT v_has_prior_booking THEN '₹786' ELSE p.final_price END AS final_price,
        p.per_session_text,
        p.ideal_for,
        p.bullet_points,
        CASE WHEN p.id = 'plan-ind-1' AND NOT v_has_prior_booking THEN '1ST BOOKING 50% OFF' ELSE p.badge END AS badge,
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

