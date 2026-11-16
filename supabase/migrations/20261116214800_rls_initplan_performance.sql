-- Cache stable auth/manager predicates once per statement for common profile and complaint policies.
DROP POLICY IF EXISTS "Insert own profile" ON public.profiles;
CREATE POLICY "Insert own profile" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (id = (select auth.uid()));

DROP POLICY IF EXISTS "Update own profile" ON public.profiles;
CREATE POLICY "Update own profile" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (select auth.uid()))
  WITH CHECK (id = (select auth.uid()));

DROP POLICY IF EXISTS "Read own profile or site admin" ON public.profiles;
CREATE POLICY "Read own profile or site admin" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (select auth.uid()) OR (select private.is_site_admin()));

DROP POLICY IF EXISTS "Student submits own" ON public.complaints;
CREATE POLICY "Student submits own" ON public.complaints
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Student reads own, site admin reads all" ON public.complaints;
CREATE POLICY "Student reads own, site admin reads all" ON public.complaints
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select private.is_site_admin()));

DROP POLICY IF EXISTS "Read own roles or site admin reads all" ON public.user_roles;
CREATE POLICY "Read own roles or site admin reads all" ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR (select private.is_site_admin()));
