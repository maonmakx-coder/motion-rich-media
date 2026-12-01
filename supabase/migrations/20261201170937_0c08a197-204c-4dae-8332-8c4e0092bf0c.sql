DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['complaints','gallery_images','library_items','news_items','page_views','profiles','schedule_files','schedule_lectures','sign_videos','site_content','user_roles'] LOOP
    EXECUTE format('CREATE POLICY "Block guest sessions" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING (((auth.jwt() ->> ''is_anonymous'')::boolean) IS NOT TRUE) WITH CHECK (((auth.jwt() ->> ''is_anonymous'')::boolean) IS NOT TRUE)', t);
  END LOOP;
END $$;