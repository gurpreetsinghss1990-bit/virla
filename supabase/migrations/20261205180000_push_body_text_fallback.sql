-- Fix: Expo push rejected with 400 (body null) when the notification JSON stores
-- its copy under "text". Push body now falls back to text/message.

CREATE OR REPLACE FUNCTION public.on_notification_inserted()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  token_row record;
  payload jsonb;
  body_meta jsonb;
  msg_body text;
  msg_deep_link text;
  sound_name text;
  chan_id text;
BEGIN
  -- Parse body
  BEGIN
    body_meta := NEW.body::jsonb;
    msg_body := coalesce(body_meta->>'body', body_meta->>'text', body_meta->>'message');
    msg_body := coalesce(nullif(btrim(msg_body), ''), 'You have a new notification.');
    msg_deep_link := body_meta->>'deepLink';
  EXCEPTION WHEN OTHERS THEN
    body_meta := NULL;
    msg_body := NEW.body;
    msg_deep_link := '';
  END;

  -- Distinguish chimes & channels (Section 10, 34)
  IF NEW.title LIKE '%Action Required%' OR NEW.title LIKE '%New Booking%' OR NEW.title LIKE '%Pending Booking%' THEN
    sound_name := 'virla_booking_alert.wav';
    chan_id := 'virla_bookings';
  ELSIF NEW.title LIKE '%Reminder%' OR NEW.title LIKE '%reminder%' THEN
    sound_name := 'virla_reminder.wav';
    chan_id := 'virla_session_reminders';
  ELSIF NEW.title LIKE '%Cancel%' OR NEW.title LIKE '%cancel%' OR NEW.title LIKE '%Book%' OR NEW.title LIKE '%Assign%' OR NEW.title LIKE '%Assigned%' OR NEW.title LIKE '%accepted%' THEN
    sound_name := 'virla_notification.wav';
    chan_id := 'virla_bookings';
  ELSE
    sound_name := 'default';
    chan_id := 'virla_general';
  END IF;

  -- Send Expo pushes
  FOR token_row IN
    SELECT token, platform
    FROM public.device_tokens
    WHERE user_id = NEW.user_id
  LOOP
    payload := json_build_object(
      'to', token_row.token,
      'title', NEW.title,
      'body', msg_body,
      'sound', sound_name,
      'channelId', chan_id,
      'data', json_build_object(
        'deepLink', msg_deep_link,
        'notificationId', NEW.id
      )
    );

    PERFORM net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      headers := '{"Content-Type": "application/json"}'::jsonb,
      body := payload
    );

    INSERT INTO public.push_delivery_logs (notification_id, user_id, device_token, platform, payload)
    VALUES (NEW.id, NEW.user_id, token_row.token, token_row.platform, payload);
  END LOOP;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_admin_on_new_enquiry()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  admin_rec RECORD; v_notify_id TEXT; v_title TEXT; v_body TEXT; v_now_ms BIGINT; v_source TEXT;
BEGIN
  v_now_ms := (EXTRACT(epoch FROM now()) * 1000)::bigint;
  v_source := COALESCE(NULLIF(trim(NEW.source), ''), 'website');
  v_title := 'New Enquiry Received 📩';
  v_body := COALESCE(NULLIF(trim(NEW.full_name), ''), 'Someone') || ' (' || COALESCE(NULLIF(trim(NEW.phone), ''), 'No phone') || ') submitted a ' || v_source || ' enquiry.';
  FOR admin_rec IN SELECT id FROM public.users WHERE role = 'admin' AND status = 'active' LOOP
    v_notify_id := 'notify-' || v_now_ms::text || '-' || floor(random() * 1000000)::text;
    INSERT INTO public.notifications (id, user_id, title, body, read, timestamp, "group", icon)
    VALUES (v_notify_id, admin_rec.id, v_title,
      json_build_object('text', v_body, 'body', v_body, 'deepLink', '/admin-panel?tab=enquiries')::text,
      false, 'Just now', 'today', 'inbox');
  END LOOP;
  RETURN NEW;
EXCEPTION WHEN others THEN RETURN NEW;
END; $$;
