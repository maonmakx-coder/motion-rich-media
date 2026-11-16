-- Reproducible database contract for the student portal improvements.
-- The live database already contains some of these objects; every statement is
-- idempotent and leaves all existing records and uploaded files intact.

CREATE TABLE IF NOT EXISTS public.schedule_lectures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dept_slug text NOT NULL,
  year_index smallint NOT NULL CHECK (year_index BETWEEN 0 AND 3),
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time time NOT NULL,
  end_time time NOT NULL,
  subject_name text NOT NULL CHECK (char_length(subject_name) BETWEEN 1 AND 200),
  lecture_type text NOT NULL CHECK (lecture_type IN ('theoretical', 'practical')),
  instructor_name text NOT NULL DEFAULT '',
  room text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT schedule_lectures_valid_time CHECK (end_time > start_time)
);

ALTER TABLE public.news_items
  ADD COLUMN IF NOT EXISTS published boolean NOT NULL DEFAULT true;

ALTER TABLE public.sign_videos
  ADD COLUMN IF NOT EXISTS thumbnail_path text;

CREATE INDEX IF NOT EXISTS schedule_lectures_department_order_idx
  ON public.schedule_lectures (dept_slug, year_index, day_of_week, start_time);

GRANT SELECT ON public.schedule_lectures TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.schedule_lectures TO authenticated;

ALTER TABLE public.schedule_lectures ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Everyone views schedule lectures" ON public.schedule_lectures;
CREATE POLICY "Everyone views schedule lectures" ON public.schedule_lectures
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Site admin inserts schedule lectures" ON public.schedule_lectures;
CREATE POLICY "Site admin inserts schedule lectures" ON public.schedule_lectures
  FOR INSERT TO authenticated WITH CHECK (private.is_site_admin());

DROP POLICY IF EXISTS "Site admin updates schedule lectures" ON public.schedule_lectures;
CREATE POLICY "Site admin updates schedule lectures" ON public.schedule_lectures
  FOR UPDATE TO authenticated
  USING (private.is_site_admin())
  WITH CHECK (private.is_site_admin());

DROP POLICY IF EXISTS "Site admin deletes schedule lectures" ON public.schedule_lectures;
CREATE POLICY "Site admin deletes schedule lectures" ON public.schedule_lectures
  FOR DELETE TO authenticated USING (private.is_site_admin());

DROP POLICY IF EXISTS "Public reads published news" ON public.news_items;
CREATE POLICY "Public reads published news" ON public.news_items
  FOR SELECT TO anon USING (published = true);

DROP POLICY IF EXISTS "Authenticated users read published news" ON public.news_items;
DROP POLICY IF EXISTS "Site admin reads all news" ON public.news_items;
CREATE POLICY "Site admin reads all news" ON public.news_items
  FOR SELECT TO authenticated
  USING (published = true OR private.is_site_admin());

DROP POLICY IF EXISTS "Site admin inserts news" ON public.news_items;
CREATE POLICY "Site admin inserts news" ON public.news_items
  FOR INSERT TO authenticated WITH CHECK (private.is_site_admin());

DROP POLICY IF EXISTS "Site admin updates news" ON public.news_items;
CREATE POLICY "Site admin updates news" ON public.news_items
  FOR UPDATE TO authenticated USING (private.is_site_admin())
  WITH CHECK (private.is_site_admin());

DROP POLICY IF EXISTS "Site admin deletes news" ON public.news_items;
CREATE POLICY "Site admin deletes news" ON public.news_items
  FOR DELETE TO authenticated USING (private.is_site_admin());

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public' AND tablename = 'schedule_lectures'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.schedule_lectures;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public' AND tablename = 'news_items'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.news_items;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public' AND tablename = 'site_content'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.site_content;
    END IF;
  END IF;
END
$$;
