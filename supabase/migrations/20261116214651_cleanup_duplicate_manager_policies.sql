-- Remove overlapping policies created by earlier staged migrations.
-- The canonical manager policy is private.is_site_admin().

DROP POLICY IF EXISTS "Site manager deletes news" ON public.news_items;
DROP POLICY IF EXISTS "Site manager inserts news" ON public.news_items;
DROP POLICY IF EXISTS "Site manager updates news" ON public.news_items;
DROP POLICY IF EXISTS "Site manager reads all news" ON public.news_items;

DROP POLICY IF EXISTS "Site manager deletes content" ON public.site_content;
DROP POLICY IF EXISTS "Site manager inserts content" ON public.site_content;
DROP POLICY IF EXISTS "Site manager updates content" ON public.site_content;

DROP POLICY IF EXISTS "Sign video manager deletes" ON public.sign_videos;
DROP POLICY IF EXISTS "Sign video manager inserts" ON public.sign_videos;
DROP POLICY IF EXISTS "Sign video manager updates" ON public.sign_videos;

DROP POLICY IF EXISTS "Site manager manages schedule lectures" ON public.schedule_lectures;
CREATE POLICY "Site admin inserts schedule lectures"
  ON public.schedule_lectures FOR INSERT TO authenticated
  WITH CHECK (private.is_site_admin());
CREATE POLICY "Site admin updates schedule lectures"
  ON public.schedule_lectures FOR UPDATE TO authenticated
  USING (private.is_site_admin())
  WITH CHECK (private.is_site_admin());
CREATE POLICY "Site admin deletes schedule lectures"
  ON public.schedule_lectures FOR DELETE TO authenticated
  USING (private.is_site_admin());

DROP POLICY IF EXISTS "Site owner uploads site files" ON storage.objects;
DROP POLICY IF EXISTS "Site owner updates site files" ON storage.objects;
DROP POLICY IF EXISTS "Site owner deletes site files" ON storage.objects;
DROP POLICY IF EXISTS "Site owner lists site files" ON storage.objects;
DROP POLICY IF EXISTS "Student reads own complaint photos, site owner all" ON storage.objects;
