-- Same trainer-notification gap existed on the remaining assignment paths:
-- website-enquiry bookings, client reschedules, and the legacy decline/timeout RPC.
CREATE OR REPLACE FUNCTION public.confirm_enquiry_booking(p_enquiry_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_enq record;
  v_phone text;
  v_user_id text;
  v_name text;
  v_start_local timestamp;
  v_end_local timestamp;
  v_start timestamptz;
  v_end timestamptz;
  v_slot text;
  v_from_text text;
  v_to_text text;
  v_day_text text;
  v_trainer record;
  v_booking_id text;
  v_otp text;
  v_price integer;
  v_pref text;
  v_lat double precision;
  v_lng double precision;
  v_now_ms bigint;
  v_notify_id text;
  v_trainer_body text;
  v_date_text text;
  v_time_text text;
  v_workout_title text;
begin
  IF NOT (public.is_admin() OR public.is_admin(public.current_user_id())) THEN
    RAISE EXCEPTION 'Access denied. Admin only.';
  END IF;

  SELECT * INTO v_enq FROM public.enquiries WHERE id::text = p_enquiry_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Enquiry not found: %', p_enquiry_id;
  END IF;

  IF v_enq.status = 'converted' AND v_enq.booking_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'success', true,
      'already_confirmed', true,
      'booking_id', v_enq.booking_id,
      'user_id', v_enq.converted_user_id
    );
  END IF;

  v_phone := regexp_replace(coalesce(v_enq.phone, ''), '\D', '', 'g');
  IF length(v_phone) = 10 THEN
    v_phone := '91' || v_phone;
  END IF;
  IF length(v_phone) < 10 THEN
    RAISE EXCEPTION 'Enquiry has no valid phone number.';
  END IF;

  v_name := nullif(btrim(coalesce(v_enq.full_name, '')), '');
  v_lat := v_enq.latitude;
  v_lng := v_enq.longitude;
  v_pref := lower(coalesce(v_enq.trainer_preference, ''));

  -- Reuse the app's existing user, otherwise pre-register the enquiry contact.
  -- Phone formats differ in the table (91-prefixed and 10-digit), so match on the last 10 digits.
  SELECT id INTO v_user_id
    FROM public.users
   WHERE right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = right(v_phone, 10)
   ORDER BY (registration_status = 'complete') DESC, created_date DESC
   LIMIT 1;

  IF v_user_id IS NULL THEN
    v_user_id := 'u-' || substr(md5(random()::text || clock_timestamp()::text), 1, 9);

    INSERT INTO public.users (
      id, name, phone, email, password_hash, avatar, role, status,
      created_date, last_login, device_info, registration_status, notification_prefs
    ) VALUES (
      v_user_id,
      coalesce(v_name, ''),
      v_phone,
      coalesce(v_enq.email, ''),
      '',
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80',
      'customer',
      'active',
      to_char(now(), 'DD/MM/YYYY'),
      now(),
      'Website enquiry',
      'complete',
      jsonb_build_object(
        'bookingUpdates', true, 'trainerMessages', true, 'offers', false,
        'membershipAlerts', true, 'workoutReminders', true, 'progressReports', true,
        'promotions', false, 'emailNotifications', true, 'smsNotifications', true,
        'pushNotifications', true
      )
    );

    INSERT INTO public.user_profiles (
      id, user_id, age, gender, height, weight, fitness_goal, preferred_workout,
      emergency_contact, medical_notes, membership_status, credits_balance,
      trainer_preference, dob, fitness_level, preferred_language, city, member_since, selected_goals
    ) VALUES (
      'prof-' || substr(md5(random()::text || clock_timestamp()::text), 1, 9),
      v_user_id, 0, '', '', '', '', '',
      '{}'::jsonb, '', 'Standard', 0,
      'no_preference', '', '', 'English', '', to_char(now(), 'Mon YYYY'), ARRAY[]::text[]
    )
    ON CONFLICT (user_id) DO NOTHING;
  ELSE
    UPDATE public.users
       SET registration_status = 'complete',
           name = CASE WHEN coalesce(btrim(name), '') = '' AND v_name IS NOT NULL THEN v_name ELSE name END
     WHERE id = v_user_id;
  END IF;

  -- Schedule from the enquiry's own date + slot strings (e.g. "Nov 30, 2026" / "04:30 PM - 05:30 PM").
  v_day_text := btrim(coalesce(v_enq.booking_date, ''));
  v_slot := btrim(coalesce(v_enq.booking_time_slot, ''));

  IF v_day_text <> '' THEN
    BEGIN
      v_start_local := to_timestamp(v_day_text, 'YYYY-MM-DD')::timestamp;
    EXCEPTION WHEN others THEN
      v_start_local := NULL;
    END;
    IF v_start_local IS NULL THEN
      BEGIN
        v_start_local := to_timestamp(v_day_text, 'Mon DD, YYYY')::timestamp;
      EXCEPTION WHEN others THEN
        v_start_local := NULL;
      END;
    END IF;
    IF v_start_local IS NULL THEN
      BEGIN
        v_start_local := to_timestamp(v_day_text, 'Mon DD YYYY')::timestamp;
      EXCEPTION WHEN others THEN
        v_start_local := NULL;
      END;
    END IF;
  END IF;

  IF v_start_local IS NULL THEN
    RAISE EXCEPTION 'Enquiry has no understandable booking date: %', v_day_text;
  END IF;

  IF position(' - ' in v_slot) > 0 THEN
    v_from_text := btrim(split_part(v_slot, ' - ', 1));
    v_to_text := btrim(split_part(v_slot, ' - ', 2));
    BEGIN
      v_start_local := v_start_local + (to_timestamp(v_from_text, 'HH12:MI AM')::time);
      v_end_local := v_start_local + ((to_timestamp(v_to_text, 'HH12:MI AM')::time) - (to_timestamp(v_from_text, 'HH12:MI AM')::time));
    EXCEPTION WHEN others THEN
      v_end_local := NULL;
    END;
  END IF;

  IF v_end_local IS NULL OR v_end_local <= v_start_local THEN
    v_end_local := v_start_local + interval '1 hour';
  END IF;

  v_start := v_start_local AT TIME ZONE 'Asia/Kolkata';
  v_end := v_end_local AT TIME ZONE 'Asia/Kolkata';

  -- Standard assignment rules: requested gender preference first, then nearest
  -- trainer inside their service area, then least loaded and best rated.
  WITH scored AS (
    SELECT t.*,
      CASE
        WHEN v_lat IS NULL OR v_lng IS NULL
          OR t.operating_latitude IS NULL OR t.operating_longitude IS NULL THEN NULL
        ELSE (6371 * acos(least(1, greatest(-1,
          cos(radians(v_lat)) * cos(radians(t.operating_latitude)) *
          cos(radians(t.operating_longitude) - radians(v_lng)) +
          sin(radians(v_lat)) * sin(radians(t.operating_latitude))
        ))))
      END AS dist
    FROM public.trainers t
    WHERE lower(t.name) NOT LIKE '%test%'
  )
  SELECT * INTO v_trainer
    FROM scored
   WHERE dist IS NULL OR dist <= coalesce(service_radius_km, 5)
   ORDER BY
     CASE
       WHEN v_pref IN ('male trainer', 'female trainer')
         AND lower(coalesce(gender, '')) = replace(v_pref, ' trainer', '') THEN 0
       ELSE 1
     END,
     CASE WHEN dist IS NULL THEN 1 ELSE 0 END,
     dist ASC,
     (SELECT count(*) FROM public.bookings b WHERE b.trainer_id = scored.id AND b.status = 'upcoming') ASC,
     rating DESC NULLS LAST
   LIMIT 1;

  IF v_trainer.id IS NULL THEN
    RAISE EXCEPTION 'No trainer available to assign this enquiry.';
  END IF;

  v_booking_id := 'booking-' || extract(epoch FROM now())::bigint || '-' || substr(md5(random()::text), 1, 9);
  v_otp := to_char(floor(1000 + random() * 9000), 'FM9999');
  v_price := coalesce(v_trainer.price, 1200);
  v_workout_title := coalesce(nullif(btrim(coalesce(v_enq.workout_experience, '')), ''), 'Personal Training');
  v_now_ms := (EXTRACT(epoch FROM now()) * 1000)::bigint;
  v_date_text := to_char(v_start AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD');
  v_time_text := to_char(v_start AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM') || ' - ' || to_char(v_end AT TIME ZONE 'Asia/Kolkata', 'HH12:MI AM');

  INSERT INTO public.bookings (
    id, status, timeline_status, otp, client_name, client_phone, trainer_name, trainer_photo,
    date, time, workout_title, price, client_id, trainer_id, address,
    session_type, duration_minutes, payment_source,
    scheduled_start_at, scheduled_end_at, request_created_at,
    acceptance_notification_count, last_acceptance_notification_at, acceptance_deadline
  ) VALUES (
    v_booking_id,
    'upcoming',
    'BOOKED',
    v_otp,
    coalesce(v_name, 'Website Enquiry'),
    v_phone,
    v_trainer.name,
    v_trainer.photo,
    v_date_text,
    v_time_text,
    v_workout_title,
    v_price,
    v_user_id,
    v_trainer.id,
    v_enq.training_address,
    'SINGLE',
    60,
    'external',
    v_start,
    v_end,
    now(),
    1,
    v_now_ms,
    -- Sessions booked days ahead must not be swept by the 30-minute
    -- acceptance timeout, so the deadline follows the session time.
    (extract(epoch FROM greatest(now() + interval '30 minutes', v_start - interval '2 hours')) * 1000)::bigint
  );

  v_notify_id := 'notify-' || v_now_ms::text || '-' || floor(random() * 1000000)::text;
  v_trainer_body := json_build_object(
    'is_meta', true,
    'body', 'Action Required: You have a pending booking request for ' || v_workout_title || ' on ' || v_date_text || ' @ ' || v_time_text || '. Please accept or decline in the app.',
    'type', 'Trainer Updates',
    'priority', 'high',
    'actionLabel', 'View Details',
    'deepLink', '/session-detail?id=' || v_booking_id
  )::text;
  INSERT INTO public.notifications (id, user_id, title, body, read, timestamp, "group", icon)
  VALUES (v_notify_id, v_trainer.id, 'Pending Booking Request — Action Required 🔔', v_trainer_body, false, 'Just now', 'today', 'bell');

  UPDATE public.enquiries
     SET status = 'converted',
         booking_id = v_booking_id,
         converted_user_id = v_user_id
   WHERE id = v_enq.id;

  RETURN jsonb_build_object(
    'success', true,
    'already_confirmed', false,
    'booking_id', v_booking_id,
    'user_id', v_user_id,
    'trainer_id', v_trainer.id,
    'trainer_name', v_trainer.name,
    'scheduled_start_at', v_start,
    'scheduled_end_at', v_end
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.reschedule_booking(p_booking_id text, p_new_date text, p_new_time text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_caller_id text;
  v_booking record;
  v_new_start_at timestamptz;
  v_new_end_at timestamptz;
  v_now_ms bigint;
  v_notify_id text;
  v_trainer_body text;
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

  IF v_booking.status != 'upcoming' THEN
     RAISE EXCEPTION 'Cannot reschedule booking in status %', v_booking.status;
  END IF;

  -- Reschedule is only allowed more than 2 hours before the scheduled start time
  IF now() >= v_booking.scheduled_start_at - interval '2 hours' THEN
    RAISE EXCEPTION 'Rescheduling is not allowed within 2 hours of the scheduled start time.';
  END IF;

  -- Parse new start and end times
  v_new_start_at := public.parse_booking_start_time(p_new_date, p_new_time);
  v_new_end_at := v_new_start_at + (coalesce(v_booking.duration_minutes, 60) * interval '1 minute');

  -- Double-booking and travel buffer check (only if trainer is assigned)
  IF v_booking.trainer_id != 'searching' THEN
    IF EXISTS (
      SELECT 1 FROM public.bookings
      WHERE trainer_id = v_booking.trainer_id
        AND status = 'upcoming'
        AND id != p_booking_id
        AND (
          (scheduled_start_at - interval '30 minutes', scheduled_end_at + interval '30 minutes') OVERLAPS 
          (v_new_start_at, v_new_end_at)
        )
    ) THEN
      RAISE EXCEPTION 'Trainer is unavailable due to an overlapping booking or travel buffer conflict.';
    END IF;

    -- Slot reservation conflicts
    IF EXISTS (
      SELECT 1 FROM public.slot_reservations
      WHERE trainer_id = v_booking.trainer_id
        AND client_id != v_booking.client_id
        AND expires_at > now()
        AND (
          (scheduled_start_at, scheduled_end_at) OVERLAPS 
          (v_new_start_at, v_new_end_at)
        )
    ) THEN
      RAISE EXCEPTION 'Trainer slot is currently reserved by another client.';
    END IF;
  END IF;

  -- Update booking with new slot details and reset to booked
  v_now_ms := (EXTRACT(epoch FROM now()) * 1000)::bigint;

  UPDATE public.bookings
  SET date = p_new_date,
      time = p_new_time,
      scheduled_start_at = v_new_start_at,
      scheduled_end_at = v_new_end_at,
      timeline_status = 'BOOKED',
      acceptance_notification_count = 1,
      last_acceptance_notification_at = v_now_ms,
      acceptance_deadline = v_now_ms + 10 * 60 * 1000
  WHERE id = p_booking_id;

  INSERT INTO public.booking_state_events (booking_id, event_type, previous_state, new_state, actor_user_id, actor_role, metadata)
  VALUES (
    p_booking_id, 
    'CLIENT_RESCHEDULED', 
    v_booking.timeline_status, 
    'BOOKED', 
    v_booking.client_id, 
    'customer', 
    jsonb_build_object('old_date', v_booking.date, 'old_time', v_booking.time, 'new_date', p_new_date, 'new_time', p_new_time)
  );

  IF v_booking.trainer_id IS NOT NULL AND v_booking.trainer_id <> 'searching' THEN
    v_notify_id := 'notify-' || v_now_ms::text || '-' || floor(random() * 1000000)::text;
    v_trainer_body := json_build_object(
      'is_meta', true,
      'body', 'Action Required: You have a pending booking request for ' || v_booking.workout_title || ' on ' || p_new_date || ' @ ' || p_new_time || '. Please accept or decline in the app.',
      'type', 'Trainer Updates',
      'priority', 'high',
      'actionLabel', 'View Details',
      'deepLink', '/session-detail?id=' || p_booking_id
    )::text;
    INSERT INTO public.notifications (id, user_id, title, body, read, timestamp, "group", icon)
    VALUES (v_notify_id, v_booking.trainer_id, 'Pending Booking Request — Action Required 🔔', v_trainer_body, false, 'Just now', 'today', 'bell');
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$function$;

CREATE OR REPLACE FUNCTION public.handle_trainer_decline_or_timeout(p_booking_id text, p_action text DEFAULT 'timeout'::text)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
AS $function$
  SELECT public.reassign_booking_trainer(p_booking_id, p_action);
$function$;
