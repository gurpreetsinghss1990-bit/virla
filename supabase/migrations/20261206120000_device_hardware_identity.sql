-- A reinstall or "Clear data" wipes the install id, so the same phone presented
-- itself as a second device and was refused with its own name, with no way to
-- log out from the removed install. The phone's hardware id (Android SSAID /
-- iOS IDFV) survives that, so the same phone reclaims its own slot at once and
-- the old install's sessions are dropped. Any other phone still waits for the
-- idle window.

ALTER TABLE public.user_devices ADD COLUMN IF NOT EXISTS hardware_id TEXT;
CREATE INDEX IF NOT EXISTS idx_user_devices_hardware ON public.user_devices (hardware_id);

DROP FUNCTION IF EXISTS public.claim_device(TEXT, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.claim_device(
  p_user_id TEXT,
  p_device_id TEXT,
  p_device_name TEXT,
  p_token TEXT,
  p_hardware_id TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.user_devices%ROWTYPE;
  v_had_row BOOLEAN := FALSE;
  v_hash TEXT := md5(p_token);
  v_same_phone BOOLEAN := FALSE;
BEGIN
  IF p_user_id IS NULL OR p_device_id IS NULL OR p_token IS NULL OR length(p_token) < 16 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_request');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_user_id) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unknown_user');
  END IF;

  SELECT * INTO v_row FROM public.user_devices WHERE user_id = p_user_id FOR UPDATE;
  v_had_row := FOUND;

  IF v_had_row THEN
    v_same_phone := v_row.device_id = p_device_id
      OR (NULLIF(p_hardware_id, '') IS NOT NULL AND v_row.hardware_id = p_hardware_id);

    -- A different phone may only take the slot once the holder has been idle 14 days.
    IF NOT v_same_phone AND v_row.revoked_at IS NULL
       AND v_row.last_seen_at > now() - interval '14 days' THEN
      INSERT INTO public.device_login_log (user_id, device_id, device_name, action)
      VALUES (p_user_id, p_device_id, p_device_name, 'blocked_duplicate');
      RETURN jsonb_build_object(
        'ok', false,
        'reason', 'active_elsewhere',
        'device_name', COALESCE(v_row.device_name, 'another device'),
        'logged_in_at', v_row.logged_in_at,
        'last_seen_at', v_row.last_seen_at
      );
    END IF;
  END IF;

  -- A reinstall presents a new device id: drop the previous install's live sessions.
  IF v_had_row AND v_row.device_id <> p_device_id THEN
    DELETE FROM public.app_sessions
     WHERE user_id = p_user_id AND device_id <> p_device_id;
  END IF;

  INSERT INTO public.user_devices AS d
    (user_id, device_id, device_name, token_hash, hardware_id, logged_in_at, last_seen_at, revoked_at)
  VALUES
    (p_user_id, p_device_id, p_device_name, v_hash, NULLIF(p_hardware_id, ''), now(), now(), NULL)
  ON CONFLICT (user_id) DO UPDATE SET
    device_id    = EXCLUDED.device_id,
    device_name  = EXCLUDED.device_name,
    token_hash   = EXCLUDED.token_hash,
    hardware_id  = COALESCE(EXCLUDED.hardware_id, d.hardware_id),
    logged_in_at = CASE WHEN d.device_id = EXCLUDED.device_id THEN d.logged_in_at ELSE now() END,
    last_seen_at = now(),
    revoked_at   = NULL;

  INSERT INTO public.device_login_log (user_id, device_id, device_name, action)
  VALUES (p_user_id, p_device_id, p_device_name,
          CASE WHEN v_same_phone THEN 'login_same_phone' ELSE 'login' END);

  RETURN jsonb_build_object('ok', true, 'device_name', p_device_name);
END;
$$;

GRANT EXECUTE ON FUNCTION public.claim_device(TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
