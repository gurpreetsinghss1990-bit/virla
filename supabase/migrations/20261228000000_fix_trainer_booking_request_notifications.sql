-- Trainer booking-request notifications were never created by the DB:
-- create_booking and _reassign_booking_trainer_internal updated/inserted the
-- booking only. Notify the assigned trainer on creation and on every reassign.

CREATE OR REPLACE FUNCTION public.create_booking(p_booking_id text, p_workout_id text, p_scheduled_start_at timestamp with time zone, p_scheduled_end_at timestamp with time zone, p_assigned_trainer_id text, p_trainer_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_client_id text;
  v_session_type text;
  v_credit_cost integer;
  v_current_credits integer;
  v_workout_title text;
  v_workout_price integer;
  v_trainer_name text;
  v_client_name text;
  v_client_phone text;
  v_now_ms bigint;
  v_date text;
  v_time text;
  v_notify_id text;
  v_trainer_body text;
BEGIN
  v_client_id := COALESCE(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(auth.uid()::text, ''),
    (public.current_user_id())
  );

  IF v_client_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF EXISTS (SELECT 1 FROM public.users WHERE id = v_client_id AND role = 'trainer') THEN
    RAISE EXCEPTION 'Trainer accounts cannot use credits to book sessions for themselves.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = v_client_id AND role IN ('customer', 'admin')) THEN
    RAISE EXCEPTION 'Only customers and admins can create bookings.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.bookings
    WHERE trainer_id = p_assigned_trainer_id
      AND status = 'upcoming'
      AND (
        (scheduled_start_at - interval '15 minutes', scheduled_end_at + interval '15 minutes') OVERLAPS 
        (p_scheduled_start_at, p_scheduled_end_at)
      )
  ) THEN
    RAISE EXCEPTION 'Trainer is unavailable due to an overlapping booking or travel buffer conflict.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.slot_reservations
    WHERE trainer_id = p_assigned_trainer_id
      AND client_id != v_client_id
      AND expires_at > now()
      AND (
        (scheduled_start_at, scheduled_end_at) OVERLAPS 
        (p_scheduled_start_at, p_scheduled_end_at)
      )
  ) THEN
    RAISE EXCEPTION 'Trainer slot is currently reserved by another client.';
  END IF;

  SELECT category, title, session_price INTO v_session_type, v_workout_title, v_workout_price 
  FROM public.workouts WHERE id = p_workout_id;
  
  IF v_workout_title IS NULL THEN
    RAISE EXCEPTION 'Workout not found: %', p_workout_id;
  END IF;

  IF v_session_type = 'COUPLE' THEN
    v_credit_cost := 2;
  ELSE
    v_credit_cost := 1;
  END IF;

  SELECT credits_balance INTO v_current_credits
  FROM public.user_profiles
  WHERE user_id = v_client_id
  FOR UPDATE;

  SELECT name, phone INTO v_client_name, v_client_phone
  FROM public.users
  WHERE id = v_client_id;

  IF v_current_credits < v_credit_cost THEN
    RAISE EXCEPTION 'Insufficient credits balance. Required: %, Available: %', v_credit_cost, v_current_credits;
  END IF;

  SELECT name INTO v_trainer_name FROM public.trainers WHERE id = p_assigned_trainer_id;

  UPDATE public.user_profiles 
  SET credits_balance = credits_balance - v_credit_cost 
  WHERE user_id = v_client_id;

  INSERT INTO public.credit_transactions (id, user_id, type, amount, date, status, credits)
  VALUES (
    'tx-' || EXTRACT(epoch FROM now())::bigint || '-' || floor(random()*1000)::text,
    v_client_id,
    'spend',
    '₹0',
    to_char(now(), 'Mon DD, YYYY'),
    'paid',
    v_credit_cost
  );

  v_now_ms := (EXTRACT(epoch FROM now()) * 1000)::bigint;
  v_date := to_char(p_scheduled_start_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD');
  v_time := to_char(p_scheduled_start_at AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM') || ' - ' || to_char(p_scheduled_end_at AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM');

  INSERT INTO public.bookings (
    id, status, timeline_status, otp, client_name, client_phone, trainer_name,
    scheduled_start_at, scheduled_end_at, date, time, workout_title, price, client_id, trainer_id,
    request_created_at, acceptance_notification_count, last_acceptance_notification_at, acceptance_deadline,
    trainer_note
  ) VALUES (
    p_booking_id,
    'upcoming',
    'BOOKED',
    to_char(floor(1000 + random() * 9000), 'FM9999'),
    v_client_name,
    v_client_phone,
    v_trainer_name,
    p_scheduled_start_at,
    p_scheduled_end_at,
    v_date,
    v_time,
    v_workout_title,
    v_workout_price,
    v_client_id,
    p_assigned_trainer_id,
    now(),
    1,
    v_now_ms,
    v_now_ms + 30 * 60 * 1000,
    p_trainer_note
  );

  IF p_assigned_trainer_id IS NOT NULL AND p_assigned_trainer_id <> 'searching' THEN
    v_notify_id := 'notify-' || v_now_ms::text || '-' || floor(random() * 1000000)::text;
    v_trainer_body := json_build_object(
      'is_meta', true,
      'body', 'Action Required: You have a pending booking request for ' || v_workout_title || ' on ' || v_date || ' @ ' || v_time || '. Please accept or decline in the app.',
      'type', 'Trainer Updates',
      'priority', 'high',
      'actionLabel', 'View Details',
      'deepLink', '/session-detail?id=' || p_booking_id
    )::text;

    INSERT INTO public.notifications (id, user_id, title, body, read, timestamp, "group", icon)
    VALUES (v_notify_id, p_assigned_trainer_id, 'Pending Booking Request — Action Required 🔔', v_trainer_body, false, 'Just now', 'today', 'bell');
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'booking_id', p_booking_id,
    'workout_title', v_workout_title,
    'trainer_name', v_trainer_name
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public._reassign_booking_trainer_internal(p_booking_id text, p_action text DEFAULT 'timeout'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_booking record;
  v_coach record;
  v_now_ms bigint;
  v_notify_id text;
  v_trainer_body text;
BEGIN
  SELECT * INTO v_booking FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Booking not found';
  END IF;

  IF v_booking.timeline_status IS DISTINCT FROM 'BOOKED' AND v_booking.timeline_status IS DISTINCT FROM 'TRAINER_ASSIGNED' THEN
    RETURN jsonb_build_object(
      'success', true,
      'reassigned', false,
      'message', 'Booking has already been accepted or progressed beyond reassignment.'
    );
  END IF;

  SELECT t.id, t.name, t.photo, t.level, t.rating, t.completed_sessions, t.specialty, t.languages, t.price
  INTO v_coach
  FROM public.trainers t
  JOIN public.users u ON u.id = t.id
  WHERE u.role = 'trainer' AND u.status = 'active'
    AND t.id != v_booking.trainer_id
    AND NOT EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.trainer_id = t.id
        AND b.status = 'upcoming'
        AND (
          (b.scheduled_start_at - interval '30 minutes', b.scheduled_end_at + interval '30 minutes') OVERLAPS
          (v_booking.scheduled_start_at, v_booking.scheduled_end_at)
        )
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.booking_state_events e
      WHERE e.booking_id = p_booking_id
        AND e.event_type = 'TRAINER_DECLINED_OR_TIMEOUT'
        AND e.actor_user_id = t.id
    )
  ORDER BY t.rating DESC, t.completed_sessions DESC
  LIMIT 1;

  v_now_ms := (EXTRACT(epoch FROM now()) * 1000)::bigint;

  IF v_coach.id IS NOT NULL THEN
    INSERT INTO public.booking_state_events (booking_id, event_type, previous_state, new_state, actor_user_id, actor_role, metadata)
    VALUES (
      p_booking_id,
      'TRAINER_DECLINED_OR_TIMEOUT',
      v_booking.timeline_status,
      v_booking.timeline_status,
      v_booking.trainer_id,
      'trainer',
      jsonb_build_object('action', p_action)
    );

    UPDATE public.bookings
    SET
      trainer_id = v_coach.id,
      trainer_name = v_coach.name,
      trainer_photo = v_coach.photo,
      trainer_level = v_coach.level,
      trainer_rating = v_coach.rating,
      trainer_completed_sessions = v_coach.completed_sessions,
      trainer_speciality = v_coach.specialty,
      trainer_languages = v_coach.languages,
      price = coalesce(v_coach.price, 1200),
      timeline_status = 'TRAINER_ASSIGNED',
      request_created_at = now(),
      acceptance_notification_count = 1,
      last_acceptance_notification_at = v_now_ms,
      acceptance_deadline = v_now_ms + 10 * 60 * 1000
    WHERE id = p_booking_id;

    INSERT INTO public.booking_state_events (booking_id, event_type, previous_state, new_state, actor_user_id, actor_role)
    VALUES (p_booking_id, 'TRAINER_REASSIGNED', v_booking.timeline_status, 'TRAINER_ASSIGNED', 'system', 'system');

    v_notify_id := 'notify-' || v_now_ms::text || '-' || floor(random() * 1000000)::text;
    v_trainer_body := json_build_object(
      'is_meta', true,
      'body', 'Action Required: You have a pending booking request for ' || v_booking.workout_title || ' on ' || v_booking.date || ' @ ' || v_booking.time || '. Please accept or decline in the app.',
      'type', 'Trainer Updates',
      'priority', 'high',
      'actionLabel', 'View Details',
      'deepLink', '/session-detail?id=' || p_booking_id
    )::text;

    INSERT INTO public.notifications (id, user_id, title, body, read, timestamp, "group", icon)
    VALUES (v_notify_id, v_coach.id, 'Pending Booking Request — Action Required 🔔', v_trainer_body, false, 'Just now', 'today', 'bell');

    RETURN jsonb_build_object('success', true, 'reassigned', true, 'trainer_id', v_coach.id);
  END IF;

  UPDATE public.bookings
  SET
    trainer_id = 'searching',
    trainer_name = 'No Trainer Available',
    timeline_status = 'BOOKED',
    acceptance_notification_count = 1,
    last_acceptance_notification_at = v_now_ms,
    acceptance_deadline = v_now_ms + 10 * 60 * 1000
  WHERE id = p_booking_id;

  INSERT INTO public.booking_state_events (booking_id, event_type, previous_state, new_state, actor_user_id, actor_role)
  VALUES (p_booking_id, 'TRAINER_POOL_EXHAUSTED', v_booking.timeline_status, 'BOOKED', 'system', 'system');

  RETURN jsonb_build_object('success', true, 'reassigned', false, 'trainer_id', 'searching');
END;
$function$;

-- Backfill: currently pending trainer-assigned bookings had no request notification.
DO $$
DECLARE
  b record;
  v_now_ms bigint := (EXTRACT(epoch FROM now()) * 1000)::bigint;
  v_notify_id text;
  v_trainer_body text;
BEGIN
  FOR b IN
    SELECT bk.id, bk.trainer_id, bk.workout_title, bk.date, bk.time
    FROM public.bookings bk
    WHERE bk.status = 'upcoming'
      AND bk.timeline_status IN ('BOOKED', 'TRAINER_ASSIGNED')
      AND bk.trainer_id IS NOT NULL
      AND bk.trainer_id <> 'searching'
      AND (bk.acceptance_deadline IS NULL OR bk.acceptance_deadline > v_now_ms)
      AND NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.user_id = bk.trainer_id
          AND position(bk.id in n.body) > 0
      )
  LOOP
    v_notify_id := 'notify-' || v_now_ms::text || '-' || floor(random() * 1000000)::text;
    v_trainer_body := json_build_object(
      'is_meta', true,
      'body', 'Action Required: You have a pending booking request for ' || b.workout_title || ' on ' || b.date || ' @ ' || b.time || '. Please accept or decline in the app.',
      'type', 'Trainer Updates',
      'priority', 'high',
      'actionLabel', 'View Details',
      'deepLink', '/session-detail?id=' || b.id
    )::text;
    INSERT INTO public.notifications (id, user_id, title, body, read, timestamp, "group", icon)
    VALUES (v_notify_id, b.trainer_id, 'Pending Booking Request — Action Required 🔔', v_trainer_body, false, 'Just now', 'today', 'bell');
  END LOOP;
END $$;
