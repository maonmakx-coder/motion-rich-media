-- Add interactive timetable rows and publish/hide support for existing news.
-- Existing PDF schedule_files and news_items records are intentionally preserved.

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

CREATE INDEX IF NOT EXISTS schedule_lectures_lookup_idx
  ON public.schedule_lectures (dept_slug, year_index, day_of_week, start_time);

GRANT SELECT ON public.schedule_lectures TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.schedule_lectures TO authenticated;
GRANT ALL ON public.schedule_lectures TO service_role;
ALTER TABLE public.schedule_lectures ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Everyone views schedule lectures" ON public.schedule_lectures;
DROP POLICY IF EXISTS "Site manager manages schedule lectures" ON public.schedule_lectures;

CREATE POLICY "Everyone views schedule lectures"
  ON public.schedule_lectures FOR SELECT TO anon, authenticated
  USING (true);
CREATE POLICY "Site manager manages schedule lectures"
  ON public.schedule_lectures FOR ALL TO authenticated
  USING (private.is_sign_video_manager())
  WITH CHECK (private.is_sign_video_manager());

DROP TRIGGER IF EXISTS schedule_lectures_touch ON public.schedule_lectures;
CREATE TRIGGER schedule_lectures_touch
  BEFORE UPDATE ON public.schedule_lectures
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Existing news remains published on migration day; the admin may later hide it.
ALTER TABLE public.news_items
  ADD COLUMN IF NOT EXISTS published boolean NOT NULL DEFAULT true;

DROP POLICY IF EXISTS "Everyone views news" ON public.news_items;
DROP POLICY IF EXISTS "Admin inserts news" ON public.news_items;
DROP POLICY IF EXISTS "Admin updates news" ON public.news_items;
DROP POLICY IF EXISTS "Admin deletes news" ON public.news_items;
DROP POLICY IF EXISTS "Public reads published news" ON public.news_items;
DROP POLICY IF EXISTS "Site manager reads all news" ON public.news_items;
DROP POLICY IF EXISTS "Site manager inserts news" ON public.news_items;
DROP POLICY IF EXISTS "Site manager updates news" ON public.news_items;
DROP POLICY IF EXISTS "Site manager deletes news" ON public.news_items;

CREATE POLICY "Public reads published news"
  ON public.news_items FOR SELECT TO anon
  USING (published = true);
CREATE POLICY "Site manager reads all news"
  ON public.news_items FOR SELECT TO authenticated
  USING (published = true OR private.is_sign_video_manager());
CREATE POLICY "Site manager inserts news"
  ON public.news_items FOR INSERT TO authenticated
  WITH CHECK (private.is_sign_video_manager());
CREATE POLICY "Site manager updates news"
  ON public.news_items FOR UPDATE TO authenticated
  USING (private.is_sign_video_manager())
  WITH CHECK (private.is_sign_video_manager());
CREATE POLICY "Site manager deletes news"
  ON public.news_items FOR DELETE TO authenticated
  USING (private.is_sign_video_manager());

-- Contact values reuse site_content so the Footer can load them with the existing public site-data function.
DROP POLICY IF EXISTS "Admin inserts content" ON public.site_content;
DROP POLICY IF EXISTS "Admin updates content" ON public.site_content;
DROP POLICY IF EXISTS "Admin deletes content" ON public.site_content;
DROP POLICY IF EXISTS "Site manager inserts content" ON public.site_content;
DROP POLICY IF EXISTS "Site manager updates content" ON public.site_content;
DROP POLICY IF EXISTS "Site manager deletes content" ON public.site_content;

CREATE POLICY "Site manager inserts content" ON public.site_content
  FOR INSERT TO authenticated WITH CHECK (private.is_sign_video_manager());
CREATE POLICY "Site manager updates content" ON public.site_content
  FOR UPDATE TO authenticated
  USING (private.is_sign_video_manager())
  WITH CHECK (private.is_sign_video_manager());
CREATE POLICY "Site manager deletes content" ON public.site_content
  FOR DELETE TO authenticated USING (private.is_sign_video_manager());

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public'
         AND tablename = 'schedule_lectures'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.schedule_lectures;
  END IF;
END
$$;
