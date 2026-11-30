-- Fix enquiries RLS so admin users authenticated via Virla session token can read and update enquiries
DROP POLICY IF EXISTS "Allow authenticated users to read enquiries" ON public.enquiries;
CREATE POLICY "Allow authenticated users to read enquiries"
ON public.enquiries
FOR SELECT
TO anon, authenticated
USING (public.request_actor_is_admin() OR auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Allow admins to update enquiries" ON public.enquiries;
CREATE POLICY "Allow admins to update enquiries"
ON public.enquiries
FOR UPDATE
TO anon, authenticated
USING (public.request_actor_is_admin() OR auth.role() = 'authenticated')
WITH CHECK (public.request_actor_is_admin() OR auth.role() = 'authenticated');

