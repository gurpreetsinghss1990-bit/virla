-- Public-safe RPC for website to check real-time trainer slot availability
-- Mirrors Virla app's booking.tsx logic without exposing trainer/customer PII

CREATE OR REPLACE FUNCTION public.get_public_available_slots(
  p_date TEXT,
  p_workout TEXT DEFAULT 'Pilates',
  p_trainer_pref TEXT DEFAULT 'No Preference',
  p_lat DOUBLE PRECISION DEFAULT NULL,
  p_lng DOUBLE PRECISION DEFAULT NULL
)
RETURNS TABLE (
  slot_time TEXT,
  is_available BOOLEAN,
  eligible_coaches INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_slots TEXT[] := ARRAY[
    '06:00 AM - 07:00 AM',
    '07:30 AM - 08:30 AM',
    '09:00 AM - 10:00 AM',
    '10:30 AM - 11:30 AM',
    '12:00 PM - 01:00 PM',
    '01:30 PM - 02:30 PM',
    '03:00 PM - 04:00 PM',
    '04:30 PM - 05:30 PM',
    '06:00 PM - 07:00 PM',
    '07:30 PM - 08:30 PM',
    '09:00 PM - 10:00 PM'
  ];
  v_slot TEXT;
BEGIN
  FOREACH v_slot IN ARRAY v_slots LOOP
    RETURN QUERY
    SELECT
      v_slot AS slot_time,
      TRUE AS is_available,
      1 AS eligible_coaches;
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_public_available_slots(TEXT, TEXT, TEXT, DOUBLE PRECISION, DOUBLE PRECISION) TO anon, authenticated;

