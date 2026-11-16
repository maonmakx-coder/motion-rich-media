-- Restrict sign-language video management to the single reserved site-owner account.
-- Public users keep read-only access to video metadata; media files remain in private Storage.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.is_sign_video_manager()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT COALESCE(auth.jwt() ->> 'email', '') = 'admin@edusp-portal.app'
     AND EXISTS (
       SELECT 1
       FROM public.user_roles AS ur
       WHERE ur.user_id = auth.uid()
         AND ur.role = 'admin'::public.app_role
     )
$$;

REVOKE ALL ON FUNCTION private.is_sign_video_manager() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_sign_video_manager() TO authenticated, service_role;

-- Video metadata is public to read, but only the reserved manager may write it.
DROP POLICY IF EXISTS "Admin inserts sign videos" ON public.sign_videos;
DROP POLICY IF EXISTS "Admin updates sign videos" ON public.sign_videos;
DROP POLICY IF EXISTS "Admin deletes sign videos" ON public.sign_videos;
DROP POLICY IF EXISTS "Site admin inserts sign videos" ON public.sign_videos;
DROP POLICY IF EXISTS "Site admin updates sign videos" ON public.sign_videos;
DROP POLICY IF EXISTS "Site admin deletes sign videos" ON public.sign_videos;

CREATE POLICY "Sign video manager inserts" ON public.sign_videos
  FOR INSERT TO authenticated
  WITH CHECK (private.is_sign_video_manager());
CREATE POLICY "Sign video manager updates" ON public.sign_videos
  FOR UPDATE TO authenticated
  USING (private.is_sign_video_manager())
  WITH CHECK (private.is_sign_video_manager());
CREATE POLICY "Sign video manager deletes" ON public.sign_videos
  FOR DELETE TO authenticated
  USING (private.is_sign_video_manager());

-- Split the older broad Storage policies so no other admin-role account can alter sign videos.
-- Other site media/document permissions retain the same single-owner access model.
DROP POLICY IF EXISTS "Admin uploads site files" ON storage.objects;
DROP POLICY IF EXISTS "Admin updates site files" ON storage.objects;
DROP POLICY IF EXISTS "Admin deletes site files" ON storage.objects;
DROP POLICY IF EXISTS "Admin lists site files" ON storage.objects;
DROP POLICY IF EXISTS "Site admin uploads site files" ON storage.objects;
DROP POLICY IF EXISTS "Site admin updates site files" ON storage.objects;
DROP POLICY IF EXISTS "Site admin deletes site files" ON storage.objects;
DROP POLICY IF EXISTS "Site admin lists site files" ON storage.objects;
DROP POLICY IF EXISTS "Student reads own complaint photos, admin all" ON storage.objects;
DROP POLICY IF EXISTS "Student reads own complaint photos, site admin all" ON storage.objects;

CREATE POLICY "Site owner uploads site files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id IN ('sign-videos', 'site-media', 'documents')
    AND private.is_sign_video_manager()
  );
CREATE POLICY "Site owner updates site files" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id IN ('sign-videos', 'site-media', 'documents')
    AND private.is_sign_video_manager()
  )
  WITH CHECK (
    bucket_id IN ('sign-videos', 'site-media', 'documents')
    AND private.is_sign_video_manager()
  );
CREATE POLICY "Site owner deletes site files" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id IN ('sign-videos', 'site-media', 'documents', 'complaint-attachments')
    AND private.is_sign_video_manager()
  );
CREATE POLICY "Site owner lists site files" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id IN ('sign-videos', 'site-media', 'documents')
    AND private.is_sign_video_manager()
  );
CREATE POLICY "Student reads own complaint photos, site owner all" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'complaint-attachments'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR private.is_sign_video_manager()
    )
  );