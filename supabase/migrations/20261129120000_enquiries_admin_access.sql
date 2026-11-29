-- 20261129120000_enquiries_admin_access.sql
-- The app talks to PostgREST as `anon` and proves identity with request headers,
-- so a policy scoped TO authenticated is never reached and the Admin > Enquiries
-- tab always renders empty. Admin-only read/update, public insert stays open.

DROP POLICY IF EXISTS "Allow authenticated users to read enquiries" ON public.enquiries;
DROP POLICY IF EXISTS "Allow admins to read enquiries" ON public.enquiries;
CREATE POLICY "Allow admins to read enquiries"
ON public.enquiries
FOR SELECT
TO anon, authenticated
USING (public.is_admin() OR public.is_admin(public.current_user_id()));

DROP POLICY IF EXISTS "Allow admins to update enquiries" ON public.enquiries;
CREATE POLICY "Allow admins to update enquiries"
ON public.enquiries
FOR UPDATE
TO anon, authenticated
USING (public.is_admin() OR public.is_admin(public.current_user_id()))
WITH CHECK (public.is_admin() OR public.is_admin(public.current_user_id()));

DROP POLICY IF EXISTS "Allow anon inserts to enquiries" ON public.enquiries;
CREATE POLICY "Allow anon inserts to enquiries"
ON public.enquiries
FOR INSERT
TO anon, authenticated
WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE ON public.enquiries TO anon, authenticated;
