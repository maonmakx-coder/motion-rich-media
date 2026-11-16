-- Limit all administrative data changes to the single account used by the
-- server-side passcode login. Students retain access only to their own complaints.
CREATE OR REPLACE FUNCTION public.is_site_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(auth.jwt() ->> 'email', '') = 'admin@edusp-portal.app'
     AND public.has_role(auth.uid(), 'admin')
$$;

REVOKE ALL ON FUNCTION public.is_site_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_site_admin() TO authenticated, service_role;

-- Student profiles remain private; only the dedicated site administrator may
-- browse profiles beyond their own account.
DROP POLICY IF EXISTS "Read own profile or admin" ON public.profiles;
CREATE POLICY "Read own profile or site admin" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_site_admin());

-- Roles: users can read their own role; the one site administrator may read all
-- and revoke roles. No client-side role grants: the protected server login grants
-- the administrator role using the service_role key for the dedicated account.
DROP POLICY IF EXISTS "Read own roles or admin reads all" ON public.user_roles;
CREATE POLICY "Read own roles or site admin reads all" ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_site_admin());
DROP POLICY IF EXISTS "Admin grants roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admin removes roles" ON public.user_roles;
CREATE POLICY "Site admin removes roles" ON public.user_roles
  FOR DELETE TO authenticated
  USING (public.is_site_admin());

-- Student complaint privacy and site-admin-only moderation.
DROP POLICY IF EXISTS "Student reads own, admin reads all" ON public.complaints;
DROP POLICY IF EXISTS "Admin updates" ON public.complaints;
DROP POLICY IF EXISTS "Admin deletes" ON public.complaints;
CREATE POLICY "Student reads own, site admin reads all" ON public.complaints
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_site_admin());
CREATE POLICY "Site admin updates complaints" ON public.complaints
  FOR UPDATE TO authenticated
  USING (public.is_site_admin())
  WITH CHECK (public.is_site_admin());
CREATE POLICY "Site admin deletes complaints" ON public.complaints
  FOR DELETE TO authenticated
  USING (public.is_site_admin());

CREATE OR REPLACE FUNCTION public.complaints_force_defaults()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_site_admin() THEN
    NEW.status := 'new';
    NEW.admin_reply := NULL;
    NEW.replied_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

-- Sign-language video metadata.
DROP POLICY IF EXISTS "Admin inserts sign videos" ON public.sign_videos;
DROP POLICY IF EXISTS "Admin updates sign videos" ON public.sign_videos;
DROP POLICY IF EXISTS "Admin deletes sign videos" ON public.sign_videos;
CREATE POLICY "Site admin inserts sign videos" ON public.sign_videos
  FOR INSERT TO authenticated WITH CHECK (public.is_site_admin());
CREATE POLICY "Site admin updates sign videos" ON public.sign_videos
  FOR UPDATE TO authenticated USING (public.is_site_admin())
  WITH CHECK (public.is_site_admin());
CREATE POLICY "Site admin deletes sign videos" ON public.sign_videos
  FOR DELETE TO authenticated USING (public.is_site_admin());

-- Editable text and image overrides.
DROP POLICY IF EXISTS "Admin inserts content" ON public.site_content;
DROP POLICY IF EXISTS "Admin updates content" ON public.site_content;
DROP POLICY IF EXISTS "Admin deletes content" ON public.site_content;
CREATE POLICY "Site admin inserts content" ON public.site_content
  FOR INSERT TO authenticated WITH CHECK (public.is_site_admin());
CREATE POLICY "Site admin updates content" ON public.site_content
  FOR UPDATE TO authenticated USING (public.is_site_admin())
  WITH CHECK (public.is_site_admin());
CREATE POLICY "Site admin deletes content" ON public.site_content
  FOR DELETE TO authenticated USING (public.is_site_admin());

-- Gallery management.
DROP POLICY IF EXISTS "Admin inserts gallery" ON public.gallery_images;
DROP POLICY IF EXISTS "Admin updates gallery" ON public.gallery_images;
DROP POLICY IF EXISTS "Admin deletes gallery" ON public.gallery_images;
CREATE POLICY "Site admin inserts gallery" ON public.gallery_images
  FOR INSERT TO authenticated WITH CHECK (public.is_site_admin());
CREATE POLICY "Site admin updates gallery" ON public.gallery_images
  FOR UPDATE TO authenticated USING (public.is_site_admin())
  WITH CHECK (public.is_site_admin());
CREATE POLICY "Site admin deletes gallery" ON public.gallery_images
  FOR DELETE TO authenticated USING (public.is_site_admin());

-- News management.
DROP POLICY IF EXISTS "Admin inserts news" ON public.news_items;
DROP POLICY IF EXISTS "Admin updates news" ON public.news_items;
DROP POLICY IF EXISTS "Admin deletes news" ON public.news_items;
CREATE POLICY "Site admin inserts news" ON public.news_items
  FOR INSERT TO authenticated WITH CHECK (public.is_site_admin());
CREATE POLICY "Site admin updates news" ON public.news_items
  FOR UPDATE TO authenticated USING (public.is_site_admin())
  WITH CHECK (public.is_site_admin());
CREATE POLICY "Site admin deletes news" ON public.news_items
  FOR DELETE TO authenticated USING (public.is_site_admin());

-- Timetable management.
DROP POLICY IF EXISTS "Admin inserts schedules" ON public.schedule_files;
DROP POLICY IF EXISTS "Admin updates schedules" ON public.schedule_files;
DROP POLICY IF EXISTS "Admin deletes schedules" ON public.schedule_files;
CREATE POLICY "Site admin inserts schedules" ON public.schedule_files
  FOR INSERT TO authenticated WITH CHECK (public.is_site_admin());
CREATE POLICY "Site admin updates schedules" ON public.schedule_files
  FOR UPDATE TO authenticated USING (public.is_site_admin())
  WITH CHECK (public.is_site_admin());
CREATE POLICY "Site admin deletes schedules" ON public.schedule_files
  FOR DELETE TO authenticated USING (public.is_site_admin());

-- Library management.
DROP POLICY IF EXISTS "Admin inserts library" ON public.library_items;
DROP POLICY IF EXISTS "Admin updates library" ON public.library_items;
DROP POLICY IF EXISTS "Admin deletes library" ON public.library_items;
CREATE POLICY "Site admin inserts library" ON public.library_items
  FOR INSERT TO authenticated WITH CHECK (public.is_site_admin());
CREATE POLICY "Site admin updates library" ON public.library_items
  FOR UPDATE TO authenticated USING (public.is_site_admin())
  WITH CHECK (public.is_site_admin());
CREATE POLICY "Site admin deletes library" ON public.library_items
  FOR DELETE TO authenticated USING (public.is_site_admin());

-- Visit statistics.
DROP POLICY IF EXISTS "Admin reads visits" ON public.page_views;
CREATE POLICY "Site admin reads visits" ON public.page_views
  FOR SELECT TO authenticated USING (public.is_site_admin());

-- Private site media and student attachments. Complaint photos remain restricted
-- to the uploader and the one site administrator.
DROP POLICY IF EXISTS "Admin uploads site files" ON storage.objects;
DROP POLICY IF EXISTS "Admin updates site files" ON storage.objects;
DROP POLICY IF EXISTS "Admin deletes site files" ON storage.objects;
DROP POLICY IF EXISTS "Admin lists site files" ON storage.objects;
DROP POLICY IF EXISTS "Student reads own complaint photos, admin all" ON storage.objects;
CREATE POLICY "Site admin uploads site files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id IN ('sign-videos', 'site-media', 'documents') AND public.is_site_admin());
CREATE POLICY "Site admin updates site files" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id IN ('sign-videos', 'site-media', 'documents') AND public.is_site_admin())
  WITH CHECK (bucket_id IN ('sign-videos', 'site-media', 'documents') AND public.is_site_admin());
CREATE POLICY "Site admin deletes site files" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id IN ('sign-videos', 'site-media', 'documents', 'complaint-attachments') AND public.is_site_admin());
CREATE POLICY "Site admin lists site files" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id IN ('sign-videos', 'site-media', 'documents') AND public.is_site_admin());
CREATE POLICY "Student reads own complaint photos, site admin all" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'complaint-attachments'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_site_admin()
    )
  );
