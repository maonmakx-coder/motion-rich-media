-- Add durable thumbnails for sign-language videos without disturbing existing files.
ALTER TABLE public.sign_videos
  ADD COLUMN IF NOT EXISTS thumbnail_path text;

-- Authenticated students should have the same read-only view of published news as visitors.
DROP POLICY IF EXISTS "Authenticated users read published news" ON public.news_items;
CREATE POLICY "Authenticated users read published news"
  ON public.news_items
  FOR SELECT TO authenticated
  USING (published = true);

-- Keep timetable reads efficient for the department/year/day/time filters.
CREATE INDEX IF NOT EXISTS schedule_lectures_department_order_idx
  ON public.schedule_lectures (dept_slug, year_index, day_of_week, start_time);

CREATE INDEX IF NOT EXISTS news_items_published_date_idx
  ON public.news_items (published, published_on DESC, created_at DESC);

-- Live timetable/news changes are broadcast to existing browser sessions.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'schedule_lectures'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.schedule_lectures;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'news_items'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.news_items;
    END IF;
  END IF;
END
$$;