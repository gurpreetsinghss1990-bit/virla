-- Migration: Notify Admins On New Enquiry Trigger
-- Description: Inserts a notification record for all active admin accounts whenever a new website/ad enquiry is created.
-- Leverages existing notifications -> push notification pipeline with deepLink to /admin-panel?tab=enquiries.

CREATE OR REPLACE FUNCTION public.notify_admin_on_new_enquiry()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  admin_rec RECORD;
  v_notify_id TEXT;
  v_title TEXT;
  v_body TEXT;
  v_now_ms BIGINT;
  v_source TEXT;
BEGIN
  v_now_ms := (EXTRACT(epoch FROM now()) * 1000)::bigint;
  v_source := COALESCE(NULLIF(trim(NEW.source), ''), 'website');
  v_title := 'New Enquiry Received 📩';
  v_body := COALESCE(NULLIF(trim(NEW.full_name), ''), 'Someone')
    || ' (' || COALESCE(NULLIF(trim(NEW.phone), ''), 'No phone') || ') submitted a '
    || v_source || ' enquiry.';

  FOR admin_rec IN
    SELECT id FROM public.users
    WHERE role = 'admin' AND status = 'active'
  LOOP
    v_notify_id := 'notify-' || v_now_ms::text || '-' || floor(random() * 1000000)::text;

    INSERT INTO public.notifications (
      id,
      user_id,
      title,
      body,
      read,
      timestamp,
      "group",
      icon
    ) VALUES (
      v_notify_id,
      admin_rec.id,
      v_title,
      json_build_object(
        'text', v_body,
        'deepLink', '/admin-panel?tab=enquiries'
      )::text,
      false,
      'Just now',
      'today',
      'inbox'
    );
  END LOOP;

  RETURN NEW;
EXCEPTION WHEN others THEN
  -- Never block enquiry insertion if notification delivery fails
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_admin_on_new_enquiry ON public.enquiries;
CREATE TRIGGER trg_notify_admin_on_new_enquiry
  AFTER INSERT ON public.enquiries
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_admin_on_new_enquiry();

