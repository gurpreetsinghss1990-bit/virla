-- Website-enquiry bookings are paid to Virla outside the app, so no wallet
-- credit is taken when the booking is created. If such a booking is cancelled
-- the customer must still get the value back, as app credits.
--
-- Normal in-app bookings are unchanged: they were already paid with credits and
-- keep the existing refund ladder.

ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS payment_source text;
UPDATE public.bookings SET payment_source = 'credits' WHERE payment_source IS NULL;
ALTER TABLE public.bookings ALTER COLUMN payment_source SET DEFAULT 'credits';
ALTER TABLE public.bookings ALTER COLUMN payment_source SET NOT NULL;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'bookings_payment_source_check') THEN
    ALTER TABLE public.bookings
      ADD CONSTRAINT bookings_payment_source_check
      CHECK (payment_source IN ('credits', 'external'));
  END IF;
END $$;

-- A client must never be able to mark its own booking as externally paid: that
-- would let it cancel and mint credits. Only SECURITY DEFINER RPCs (postgres)
-- may set it.
CREATE OR REPLACE FUNCTION public.guard_booking_payment_source()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.payment_source := 'credits';
    ELSIF NEW.payment_source IS DISTINCT FROM OLD.payment_source THEN
      NEW.payment_source := OLD.payment_source;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_booking_payment_source ON public.bookings;
CREATE TRIGGER guard_booking_payment_source
  BEFORE INSERT OR UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.guard_booking_payment_source();

CREATE OR REPLACE FUNCTION public.cancel_booking(p_booking_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  v_caller_id text;
  v_booking record;
  v_credit_cost integer;
  v_refund_amount integer := 0;
  v_trainer_amount integer := 0;
  v_mins numeric;
  v_pre_acceptance boolean;
  v_is_late boolean;
  v_external boolean;
BEGIN
  v_caller_id := COALESCE(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (public.current_user_id())
  );

  IF v_caller_id IS NULL THEN
     RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;

  IF v_booking.client_id != v_caller_id AND NOT public.is_admin(v_caller_id) THEN
     RAISE EXCEPTION 'Access denied';
  END IF;

  IF v_booking.status = 'cancelled' THEN
     RETURN jsonb_build_object('success', true, 'late', false);
  END IF;

  IF v_booking.status != 'upcoming' THEN
     RAISE EXCEPTION 'Cannot cancel booking in status %', v_booking.status;
  END IF;

  v_mins := EXTRACT(epoch FROM (v_booking.scheduled_start_at - now())) / 60.0;

  IF v_mins <= 0 THEN
    RAISE EXCEPTION 'Cannot cancel a session that has already started or passed.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.workouts WHERE title = v_booking.workout_title AND category = 'COUPLE') THEN
    v_credit_cost := 2;
  ELSE
    v_credit_cost := 1;
  END IF;

  v_external := coalesce(v_booking.payment_source, 'credits') = 'external';
  v_pre_acceptance := coalesce(v_booking.timeline_status, 'BOOKED') IN ('BOOKED', 'TRAINER_ASSIGNED');

  IF v_external THEN
    -- Paid outside the app: refund as credits. Nothing was debited at booking
    -- time, so the full amount back is the correct outcome.
    IF v_pre_acceptance OR v_mins >= 60 THEN
      v_refund_amount := v_credit_cost;
      v_trainer_amount := 0;
    ELSIF v_mins >= 30 THEN
      v_refund_amount := floor(v_credit_cost / 2.0)::integer;
      v_trainer_amount := 100;
    ELSE
      v_refund_amount := 0;
      v_trainer_amount := 250;
    END IF;
  ELSIF v_mins >= 60 THEN
    -- Free cancellation: full refund, trainer gets nothing
    v_refund_amount := v_credit_cost;
    v_trainer_amount := 0;
  ELSIF v_mins >= 30 THEN
    -- Half session rate charged (credits are integers: refund floor(cost/2)); trainer Rs 100
    v_refund_amount := floor(v_credit_cost / 2.0)::integer;
    v_trainer_amount := 100;
  ELSE
    -- Full session rate charged; trainer Rs 250
    v_refund_amount := 0;
    v_trainer_amount := 250;
  END IF;

  v_is_late := v_mins < 60 AND NOT (v_external AND v_pre_acceptance);

  IF v_refund_amount > 0 THEN
    UPDATE public.user_profiles
    SET credits_balance = coalesce(credits_balance, 0) + v_refund_amount
    WHERE user_id = v_booking.client_id;

    INSERT INTO public.user_profiles (id, user_id, credits_balance)
    SELECT 'prof-' || substr(md5(random()::text || clock_timestamp()::text), 1, 9),
           v_booking.client_id, v_refund_amount
    WHERE NOT EXISTS (
      SELECT 1 FROM public.user_profiles WHERE user_id = v_booking.client_id
    );

    INSERT INTO public.credit_transactions (id, user_id, type, amount, date, status, credits)
    VALUES (
      'tx-' || EXTRACT(epoch FROM now())::bigint || '-' || floor(random()*1000)::text,
      v_booking.client_id,
      'refund',
      '₹0',
      to_char(now(), 'Mon DD, YYYY'),
      'paid',
      v_refund_amount
    );
  END IF;

  UPDATE public.bookings
  SET status = 'cancelled',
      timeline_status = 'SESSION_CLOSED',
      rating_details = jsonb_strip_nulls(
        coalesce(rating_details, '{}'::jsonb) ||
        jsonb_build_object(
          'cancelledAtStage', v_booking.timeline_status,
          'cancelledAt', extract(epoch from now()) * 1000
        )
      )
  WHERE id = p_booking_id;

  IF v_booking.trainer_id != 'searching' AND v_trainer_amount > 0 THEN
    INSERT INTO public.trainer_earnings (id, trainer_id, booking_id, client_name, amount, date, type)
    VALUES (
      'earn-' || EXTRACT(epoch FROM now())::bigint || '-' || floor(random()*1000)::text,
      v_booking.trainer_id,
      p_booking_id,
      v_booking.client_name || ' (Client Cancel)',
      v_trainer_amount,
      to_char(now(), 'Mon DD, YYYY'),
      'no_show_compensation'
    );
  END IF;

  INSERT INTO public.booking_state_events (booking_id, event_type, previous_state, new_state, actor_user_id, actor_role, metadata)
  VALUES (
    p_booking_id,
    CASE WHEN v_is_late THEN 'LATE_CANCELLATION' ELSE 'EARLY_CANCELLATION' END,
    v_booking.timeline_status,
    'SESSION_CLOSED',
    v_caller_id,
    'customer',
    jsonb_build_object(
      'refund_credits', v_refund_amount,
      'trainer_compensation', v_trainer_amount,
      'payment_source', coalesce(v_booking.payment_source, 'credits')
    )
  );

  RETURN jsonb_build_object('success', true, 'late', v_is_late, 'refund_credits', v_refund_amount);
END;
$function$;

GRANT EXECUTE ON FUNCTION public.cancel_booking(text) TO anon, authenticated;
