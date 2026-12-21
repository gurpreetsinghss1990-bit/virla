-- The 1st-session 50% offer is consumed only when a discounted order is actually paid.
-- Previously create-payment-order marked the flag at order creation, so an abandoned,
-- cancelled or retried checkout permanently lost the offer while the pricing screen
-- still showed it. The flag now flips inside atomic fulfillment of a ₹749 order.

CREATE OR REPLACE FUNCTION public.fulfill_payment_order(p_merchant_txn_no text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_tx RECORD;
  v_current_balance INT;
  v_new_balance INT;
  v_today DATE := CURRENT_DATE;
  v_official_expiry DATE;
  v_grace_expiry DATE;
  v_lot_id TEXT;
  v_date_str TEXT;
BEGIN
  -- ATOMIC ROW LOCK: Only ONE concurrent worker (Webhook OR verify-order) can proceed
  SELECT * INTO v_tx
  FROM public.credit_transactions
  WHERE id = p_merchant_txn_no
  FOR UPDATE;

  -- 1. Check if order exists
  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'status', 'not_found',
      'error', 'Order not found'
    );
  END IF;

  -- 2. IDEMPOTENCY CHECK: If already fulfilled, return paid immediately
  IF v_tx.status = 'paid' THEN
    SELECT credits_balance INTO v_current_balance
    FROM public.user_profiles
    WHERE user_id = v_tx.user_id;

    RETURN jsonb_build_object(
      'success', true,
      'status', 'already_processed',
      'merchant_txn_no', p_merchant_txn_no,
      'credits', v_tx.credits,
      'new_balance', COALESCE(v_current_balance, 0),
      'balance', COALESCE(v_current_balance, 0)
    );
  END IF;

  -- 3. Atomically Lock and Update user profile balance
  SELECT credits_balance INTO v_current_balance
  FROM public.user_profiles
  WHERE user_id = v_tx.user_id
  FOR UPDATE;

  v_new_balance := COALESCE(v_current_balance, 0) + v_tx.credits;

  UPDATE public.user_profiles
  SET
    credits_balance = v_new_balance,
    updated_at = now()
  WHERE user_id = v_tx.user_id;

  -- 3b. A paid discounted single session gives away the one-time 50% offer
  IF v_tx.credits = 1 AND v_tx.amount = '₹749' THEN
    INSERT INTO public.user_profiles (id, user_id, credits_balance, first_session_discount_used)
    VALUES ('up-' || substr(md5(random()::text || clock_timestamp()::text), 1, 12), v_tx.user_id, v_new_balance, true)
    ON CONFLICT (user_id) DO UPDATE
      SET first_session_discount_used = true;
  END IF;

  -- 4. Mark transaction as paid
  v_date_str := to_char(now(), 'Mon DD, YYYY');
  UPDATE public.credit_transactions
  SET
    status = 'paid',
    date = v_date_str
  WHERE id = p_merchant_txn_no;

  -- 5. Allocate Credit Lot with 6-month validity and UNIQUE order_id constraint
  v_official_expiry := v_today + INTERVAL '6 months';
  v_grace_expiry := v_official_expiry + INTERVAL '7 days';
  v_lot_id := 'lot-' || (extract(epoch from now()) * 1000)::bigint || '-' || floor(random() * 1000000)::int;

  INSERT INTO public.credit_lots (
    id,
    user_id,
    original_purchaser_id,
    original_purchase_date,
    official_expiry_date,
    grace_expiry_date,
    initial_credits,
    remaining_credits,
    original_lot_id,
    order_id
  ) VALUES (
    v_lot_id,
    v_tx.user_id,
    v_tx.user_id,
    v_today,
    v_official_expiry,
    v_grace_expiry,
    v_tx.credits,
    v_tx.credits,
    NULL,
    p_merchant_txn_no
  )
  ON CONFLICT (order_id) DO NOTHING;

  RETURN jsonb_build_object(
    'success', true,
    'status', 'paid',
    'merchant_txn_no', p_merchant_txn_no,
    'credits', v_tx.credits,
    'new_balance', v_new_balance,
    'balance', v_new_balance
  );
END;
$function$;

-- The flag is no longer set at order creation, so a later failed order must not
-- release an offer that was already legitimately used.
DROP TRIGGER IF EXISTS trg_release_first_session_discount ON public.credit_transactions;
DROP FUNCTION IF EXISTS public.release_first_session_discount_on_failure();

-- Repair offers burned by abandoned or retried checkouts under the old logic.
UPDATE public.user_profiles p
SET first_session_discount_used = false
WHERE p.first_session_discount_used = true
  AND NOT EXISTS (
    SELECT 1 FROM public.credit_transactions t
    WHERE t.user_id = p.user_id
      AND t.type = 'purchase'
      AND t.status = 'paid'
      AND t.amount = '₹749'
  );
