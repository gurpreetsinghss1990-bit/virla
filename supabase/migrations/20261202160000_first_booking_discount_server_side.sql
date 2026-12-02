-- The 50% first-booking offer on SINGLE SESSION (plan-ind-1) was display-only:
-- get_pricing_plans_for_user showed ₹786 while create-payment-order charged
-- ₹1574. Eligibility must be decided and consumed by the server, and the
-- identity must come from the signed session token, not a client-supplied id.

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS first_session_discount_used boolean NOT NULL DEFAULT false;

-- Resolve a caller from the signed session token (edge functions only).
CREATE OR REPLACE FUNCTION public.resolve_session_user(p_token text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_secret text;
  v_uid text;
BEGIN
  IF p_token IS NULL OR length(btrim(p_token)) = 0 THEN
    RETURN NULL;
  END IF;
  SELECT value INTO v_secret FROM public.app_secrets WHERE name = 'session_secret';
  IF v_secret IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT user_id INTO v_uid
    FROM public.app_sessions
   WHERE token_hash = encode(sha256(convert_to(v_secret || p_token, 'UTF8')), 'hex')
     AND expires_at > now();
  RETURN v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_session_user(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_session_user(text) TO service_role;

-- Atomically burn the one-time first-booking discount for a user id.
CREATE OR REPLACE FUNCTION public.claim_first_session_discount(p_user_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rows int := 0;
BEGIN
  IF p_user_id IS NULL OR length(btrim(p_user_id)) = 0 THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.bookings b
     WHERE b.client_id = p_user_id
       AND coalesce(lower(b.status), '') <> 'cancelled'
  ) THEN
    RETURN false;
  END IF;

  INSERT INTO public.user_profiles (id, user_id, credits_balance, first_session_discount_used)
  VALUES ('up-' || substr(md5(random()::text || clock_timestamp()::text), 1, 12), p_user_id, 0, true)
  ON CONFLICT (user_id) DO UPDATE
    SET first_session_discount_used = true
    WHERE public.user_profiles.first_session_discount_used = false;

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_first_session_discount(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_first_session_discount(text) TO service_role;

-- A failed or abandoned payment must not burn the offer.
CREATE OR REPLACE FUNCTION public.release_first_session_discount_on_failure()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.type = 'purchase'
     AND lower(coalesce(NEW.status, '')) IN ('failed', 'cancelled')
     AND lower(coalesce(OLD.status, '')) = 'pending'
  THEN
    UPDATE public.user_profiles
       SET first_session_discount_used = false
     WHERE user_id = NEW.user_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_release_first_session_discount ON public.credit_transactions;
CREATE TRIGGER trg_release_first_session_discount
  AFTER UPDATE OF status ON public.credit_transactions
  FOR EACH ROW EXECUTE FUNCTION public.release_first_session_discount_on_failure();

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
      CASE WHEN v_offer AND p.id = 'plan-ind-1' THEN '50% off · 1st Booking' ELSE p.savings END,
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
