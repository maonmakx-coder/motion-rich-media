ALTER TABLE public.page_views ENABLE ROW LEVEL SECURITY;
DROP POLICY "Anyone records a visit" ON public.page_views;
CREATE POLICY "Visitors record valid page visits" ON public.page_views
FOR INSERT TO anon, authenticated
WITH CHECK (
  path IN ('/', '/departments', '/deaf-support', '/guide', '/schedules', '/library', '/news', '/gallery', '/sign-language', '/student', '/admin')
  OR path IN ('/departments/educational-technology', '/departments/art-education', '/departments/music-education', '/departments/home-economics', '/departments/educational-psychological')
);
REVOKE INSERT ON public.page_views FROM anon, authenticated;
GRANT INSERT (path) ON public.page_views TO anon, authenticated;

ALTER TABLE public.schedule_files ADD COLUMN published boolean NOT NULL DEFAULT true;
COMMENT ON COLUMN public.schedule_files.published IS 'Only published schedule metadata is visible to visitors; existing schedules remain published.';
DROP POLICY "Everyone views schedules" ON public.schedule_files;
CREATE POLICY "Visitors view published schedules" ON public.schedule_files
FOR SELECT TO anon, authenticated USING (published = true);
CREATE POLICY "Site admin views all schedule files" ON public.schedule_files
FOR SELECT TO authenticated USING (private.is_site_admin());