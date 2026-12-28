-- A website enquiry can sit in the Admin panel for days. Confirming one whose
-- slot has already passed used to create a live "upcoming" session in the past
-- (the app would then show it as a training that never happened).
--
-- External bookings are created only by confirm_enquiry_booking, so this guard
-- is scoped to them and leaves every in-app booking untouched.

CREATE OR REPLACE FUNCTION public.guard_external_booking_schedule()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.payment_source = 'external'
     AND NEW.scheduled_start_at IS NOT NULL
     AND NEW.scheduled_start_at <= now()
  THEN
    RAISE EXCEPTION 'Enquiry slot (%) is in the past. Ask the customer to rebook before confirming.', NEW.scheduled_start_at
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_external_booking_schedule ON public.bookings;
CREATE TRIGGER trg_guard_external_booking_schedule
  BEFORE INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.guard_external_booking_schedule();
