-- Remove broad default object grants from public timetable, news and editable content tables.
-- Public visitors can SELECT only. Authenticated users still pass the per-row RLS rules
-- before any INSERT/UPDATE/DELETE; the manager policies remain the only write path.

REVOKE ALL ON TABLE public.schedule_lectures FROM anon, authenticated;
GRANT SELECT ON TABLE public.schedule_lectures TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.schedule_lectures TO authenticated;

REVOKE ALL ON TABLE public.news_items FROM anon, authenticated;
GRANT SELECT ON TABLE public.news_items TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.news_items TO authenticated;

REVOKE ALL ON TABLE public.site_content FROM anon, authenticated;
GRANT SELECT ON TABLE public.site_content TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.site_content TO authenticated;
