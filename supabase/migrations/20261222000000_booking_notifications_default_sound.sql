-- Booking notifications should use the phone's default notification sound.
-- The old virla_bookings channel was created with a custom sound and Android
-- does not allow changing a channel's sound after creation, so booking pushes
-- now target a new default-sound channel.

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

  IF NEW.title ILIKE '%Action Required%'
     OR NEW.title ILIKE '%Booking%'
     OR NEW.title ILIKE '%Assign%'
     OR NEW.title ILIKE '%Cancel%'
     OR NEW.title ILIKE '%Accept%' THEN
    sound_name := 'default';
    chan_id := 'virla_bookings_default';
  ELSIF NEW.title ILIKE '%Reminder%' THEN
    sound_name := 'virla_reminder.wav';
    chan_id := 'virla_session_reminders';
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
