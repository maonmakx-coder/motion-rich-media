ALTER POLICY "Visitors record valid page visits" ON public.page_views
WITH CHECK (path IN ('/', '/departments', '/deaf-support', '/guide', '/schedules', '/library', '/news', '/gallery', '/sign-language', '/student', '/admin', '/departments/educational-technology', '/departments/art-education', '/departments/music-education', '/departments/home-economics', '/departments/educational-psychological-sciences'));
DROP POLICY "Visitors view published schedules" ON public.schedule_files;
DROP POLICY "Site admin views all schedule files" ON public.schedule_files;
CREATE POLICY "Public reads published schedule files" ON public.schedule_files FOR SELECT TO anon USING (published = true);
CREATE POLICY "Members read published schedules or site admin reads all" ON public.schedule_files FOR SELECT TO authenticated USING ((published = true) OR private.is_site_admin());