-- «تسجيل المواد الإلكترونية»: course catalogue, one registration per student, and the registration window.
-- Applied to the project database directly (the Lovable rules keep supabase/migrations/ for Lovable).
-- Additive only: no existing table, row or policy is changed or removed.

-- Optional university number on the existing student profile (nullable; existing rows untouched).
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS student_code text
  CHECK (student_code IS NULL OR char_length(student_code) <= 40);

-- Courses that the site administrator adds. A course with no department / year applies to every student.
CREATE TABLE IF NOT EXISTS public.course_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dept_slug text,
  year_index smallint CHECK (year_index IS NULL OR (year_index >= 0 AND year_index <= 3)),
  code text NOT NULL DEFAULT '' CHECK (char_length(code) <= 40),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
  credit_hours numeric(4,1) NOT NULL DEFAULT 3 CHECK (credit_hours >= 0 AND credit_hours <= 30),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.course_catalog ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read courses" ON public.course_catalog FOR SELECT TO authenticated USING (true);
CREATE POLICY "Site admin adds courses" ON public.course_catalog FOR INSERT TO authenticated WITH CHECK (private.is_site_admin());
CREATE POLICY "Site admin edits courses" ON public.course_catalog FOR UPDATE TO authenticated USING (private.is_site_admin()) WITH CHECK (private.is_site_admin());
CREATE POLICY "Site admin removes courses" ON public.course_catalog FOR DELETE TO authenticated USING (private.is_site_admin());
CREATE TRIGGER course_catalog_touch BEFORE UPDATE ON public.course_catalog FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- The registration window (a single row).
CREATE TABLE IF NOT EXISTS public.course_registration_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  is_open boolean NOT NULL DEFAULT true,
  opens_at timestamptz,
  closes_at timestamptz,
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 1000),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.course_registration_settings (id) VALUES (true) ON CONFLICT DO NOTHING;
ALTER TABLE public.course_registration_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Everyone reads registration window" ON public.course_registration_settings FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Site admin edits registration window" ON public.course_registration_settings FOR UPDATE TO authenticated USING (private.is_site_admin()) WITH CHECK (private.is_site_admin());
CREATE TRIGGER course_registration_settings_touch BEFORE UPDATE ON public.course_registration_settings FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION private.course_registration_open()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT COALESCE((
    SELECT s.is_open
       AND (s.opens_at IS NULL OR now() >= s.opens_at)
       AND (s.closes_at IS NULL OR now() <= s.closes_at)
    FROM public.course_registration_settings AS s WHERE s.id
  ), false)
$$;
REVOKE ALL ON FUNCTION private.course_registration_open() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.course_registration_open() TO authenticated, service_role;

-- One registration per student: the student's account id is the primary key, so saving again
-- updates the same row instead of creating a copy.
CREATE TABLE IF NOT EXISTS public.course_registrations (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  course_ids uuid[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.course_registrations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Student reads own registration, site admin reads all" ON public.course_registrations
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR private.is_site_admin());
CREATE POLICY "Student creates own registration while open" ON public.course_registrations
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND private.course_registration_open() AND NOT private.is_site_admin());
CREATE POLICY "Student updates own registration while open" ON public.course_registrations
  FOR UPDATE TO authenticated USING (user_id = auth.uid() AND private.course_registration_open())
  WITH CHECK (user_id = auth.uid() AND private.course_registration_open());

-- Keep only real, distinct course ids, and stamp the save time on the server.
CREATE OR REPLACE FUNCTION public.course_registrations_normalize()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.course_ids := COALESCE(ARRAY(
    SELECT DISTINCT c.id FROM public.course_catalog AS c WHERE c.id = ANY (NEW.course_ids)
  ), '{}');
  IF array_length(NEW.course_ids, 1) IS NULL OR array_length(NEW.course_ids, 1) = 0 THEN
    RAISE EXCEPTION 'اختر مادة واحدة على الأقل' USING ERRCODE = '22023';
  END IF;
  NEW.updated_at := now();
  IF TG_OP = 'INSERT' THEN NEW.created_at := now(); ELSE NEW.created_at := OLD.created_at; NEW.user_id := OLD.user_id; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.course_registrations_normalize() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER course_registrations_normalize BEFORE INSERT OR UPDATE ON public.course_registrations
  FOR EACH ROW EXECUTE FUNCTION public.course_registrations_normalize();

GRANT SELECT ON public.course_catalog, public.course_registration_settings, public.course_registrations TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.course_catalog TO authenticated;
GRANT UPDATE ON public.course_registration_settings TO authenticated;
GRANT INSERT, UPDATE ON public.course_registrations TO authenticated;
GRANT SELECT ON public.course_registration_settings TO anon;

-- ---------------------------------------------------------------------------------------------
-- 2026-12-02: one registration per student, locked after the first save; the student code is
-- saved once and then changed by the site administrator only.
-- ---------------------------------------------------------------------------------------------

-- The administrator can let every registered student change their registration…
ALTER TABLE public.course_registration_settings ADD COLUMN IF NOT EXISTS allow_changes boolean NOT NULL DEFAULT false;
-- …or one student (cleared again by that student's next save).
ALTER TABLE public.course_registrations ADD COLUMN IF NOT EXISTS edit_unlocked boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION private.course_registration_changes_allowed()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT COALESCE((SELECT s.allow_changes FROM public.course_registration_settings AS s WHERE s.id), false)
$$;
REVOKE ALL ON FUNCTION private.course_registration_changes_allowed() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.course_registration_changes_allowed() TO authenticated, service_role;

-- A student changes a saved registration only when the administrator allowed it.
DROP POLICY IF EXISTS "Student updates own registration while open" ON public.course_registrations;
CREATE POLICY "Student updates own registration when allowed" ON public.course_registrations
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND NOT private.is_site_admin() AND private.course_registration_open()
         AND (edit_unlocked OR private.course_registration_changes_allowed()))
  WITH CHECK (user_id = auth.uid() AND private.course_registration_open());
-- The administrator only switches «السماح بالتعديل» for a student (the trigger keeps everything else).
CREATE POLICY "Site admin allows a student to edit" ON public.course_registrations
  FOR UPDATE TO authenticated USING (private.is_site_admin()) WITH CHECK (private.is_site_admin());

CREATE OR REPLACE FUNCTION public.course_registrations_normalize()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND private.is_site_admin() THEN
    -- Administrator: only «السماح بالتعديل» changes; the student's courses and save time stay.
    NEW.user_id := OLD.user_id;
    NEW.course_ids := OLD.course_ids;
    NEW.created_at := OLD.created_at;
    NEW.updated_at := OLD.updated_at;
    RETURN NEW;
  END IF;
  NEW.course_ids := COALESCE(ARRAY(
    SELECT DISTINCT c.id FROM public.course_catalog AS c WHERE c.id = ANY (NEW.course_ids)
  ), '{}');
  IF array_length(NEW.course_ids, 1) IS NULL OR array_length(NEW.course_ids, 1) = 0 THEN
    RAISE EXCEPTION 'اختر مادة واحدة على الأقل' USING ERRCODE = '22023';
  END IF;
  NEW.updated_at := now();
  -- A student's save uses up a one-time permission; a student can never grant it.
  NEW.edit_unlocked := false;
  IF TG_OP = 'INSERT' THEN NEW.created_at := now(); ELSE NEW.created_at := OLD.created_at; NEW.user_id := OLD.user_id; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.course_registrations_normalize() FROM PUBLIC, anon, authenticated;

-- The student code: the student saves it once; after that only the administrator (server, service
-- role) changes it. A student's own update keeps the saved code.
CREATE OR REPLACE FUNCTION public.profiles_keep_student_code()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.student_code := NULLIF(btrim(NEW.student_code), '');
  IF auth.uid() IS NOT NULL AND auth.uid() = OLD.id AND NOT private.is_site_admin()
     AND OLD.student_code IS NOT NULL AND btrim(OLD.student_code) <> '' THEN
    NEW.student_code := OLD.student_code;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.profiles_keep_student_code() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS profiles_keep_student_code ON public.profiles;
CREATE TRIGGER profiles_keep_student_code BEFORE UPDATE OF student_code ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.profiles_keep_student_code();

-- ---------------------------------------------------------------------------
-- Lecture status (applied live as migration schedule_lectures_status)
-- ---------------------------------------------------------------------------
ALTER TABLE public.schedule_lectures ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'confirmed';
ALTER TABLE public.schedule_lectures ADD CONSTRAINT schedule_lectures_status_check CHECK (status IN ('confirmed','soon','off'));
COMMENT ON COLUMN public.schedule_lectures.status IS 'confirmed = مؤكدة, soon = قريبًا, off = إجازة';

-- ---------------------------------------------------------------------------
-- Personalised timetable and library (applied live as migration student_scope_schedule_library)
-- ---------------------------------------------------------------------------
-- Personalised timetable and library: each student reads only the lectures and
-- library files of the department and year saved on their own profile; the
-- site admin keeps reading everything. Department and year are chosen once by
-- the student, then only the site admin (or the service role) can change them.

CREATE OR REPLACE FUNCTION private.department_name(slug text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE slug
    WHEN 'educational-technology' THEN 'تكنولوجيا التعليم'
    WHEN 'art-education' THEN 'التربية الفنية'
    WHEN 'music-education' THEN 'التربية الموسيقية'
    WHEN 'home-economics' THEN 'الاقتصاد المنزلي'
    WHEN 'educational-psychological-sciences' THEN 'العلوم التربوية والنفسية'
  END
$$;

CREATE OR REPLACE FUNCTION private.study_year_label(year_index text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE year_index
    WHEN '0' THEN 'الفرقة الأولى'
    WHEN '1' THEN 'الفرقة الثانية'
    WHEN '2' THEN 'الفرقة الثالثة'
    WHEN '3' THEN 'الفرقة الرابعة'
  END
$$;

CREATE OR REPLACE FUNCTION private.my_department()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT NULLIF(btrim(p.department), '') FROM public.profiles p WHERE p.id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION private.my_study_year()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT NULLIF(btrim(p.study_year), '') FROM public.profiles p WHERE p.id = auth.uid()
$$;

REVOKE ALL ON FUNCTION private.department_name(text), private.study_year_label(text),
  private.my_department(), private.my_study_year() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.department_name(text), private.study_year_label(text),
  private.my_department(), private.my_study_year() TO authenticated, service_role;

-- Department and year: valid values only, chosen once, then admin-only.
CREATE OR REPLACE FUNCTION public.profiles_lock_study_scope()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = 'public' AS $$
BEGIN
  NEW.department := NULLIF(btrim(NEW.department), '');
  NEW.study_year := NULLIF(btrim(NEW.study_year), '');
  IF TG_OP = 'UPDATE' AND auth.uid() IS NOT NULL AND auth.uid() = OLD.id AND NOT private.is_site_admin() THEN
    IF NULLIF(btrim(OLD.department), '') IS NOT NULL THEN NEW.department := OLD.department; END IF;
    IF NULLIF(btrim(OLD.study_year), '') IS NOT NULL THEN NEW.study_year := OLD.study_year; END IF;
  END IF;
  IF NEW.department IS NOT NULL AND private.department_name(NEW.department) IS NULL THEN
    RAISE EXCEPTION 'invalid department' USING ERRCODE = '22023';
  END IF;
  IF NEW.study_year IS NOT NULL AND private.study_year_label(NEW.study_year) IS NULL THEN
    RAISE EXCEPTION 'invalid study year' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.profiles_lock_study_scope() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS profiles_lock_study_scope ON public.profiles;
CREATE TRIGGER profiles_lock_study_scope
  BEFORE INSERT OR UPDATE OF department, study_year ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.profiles_lock_study_scope();

-- Timetable: own department/year, or the site admin.
DROP POLICY IF EXISTS "Everyone views schedule lectures" ON public.schedule_lectures;
DROP POLICY IF EXISTS "Students view own schedule lectures" ON public.schedule_lectures;
CREATE POLICY "Students view own schedule lectures" ON public.schedule_lectures
  FOR SELECT TO authenticated
  USING (
    (SELECT private.is_site_admin())
    OR (dept_slug = (SELECT private.my_department()) AND year_index::text = (SELECT private.my_study_year()))
  );

-- Library: own department/year (stored as Arabic labels), or the site admin.
DROP POLICY IF EXISTS "Everyone views library" ON public.library_items;
DROP POLICY IF EXISTS "Students view own library" ON public.library_items;
CREATE POLICY "Students view own library" ON public.library_items
  FOR SELECT TO authenticated
  USING (
    (SELECT private.is_site_admin())
    OR (dept = (SELECT private.department_name(private.my_department()))
        AND study_year = (SELECT private.study_year_label(private.my_study_year())))
  );

-- ---------------------------------------------------------------------------
-- Exam timetable (applied live as migration schedule_exams)
-- ---------------------------------------------------------------------------
-- Exam timetable, separate from the lectures: own table, own admin form, own student view.
-- Students read only the exams of their own department and year; the site admin manages all.
CREATE TABLE IF NOT EXISTS public.schedule_exams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dept_slug text NOT NULL CHECK (private.department_name(dept_slug) IS NOT NULL),
  year_index smallint NOT NULL CHECK (year_index BETWEEN 0 AND 3),
  exam_type text NOT NULL DEFAULT 'theoretical' CHECK (exam_type IN ('theoretical', 'applied')),
  subject_name text NOT NULL CHECK (char_length(btrim(subject_name)) BETWEEN 1 AND 200),
  exam_date date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  committee text NOT NULL DEFAULT '' CHECK (char_length(committee) <= 160),
  room text NOT NULL DEFAULT '' CHECK (char_length(room) <= 120),
  seat_from text NOT NULL DEFAULT '' CHECK (char_length(seat_from) <= 40),
  seat_to text NOT NULL DEFAULT '' CHECK (char_length(seat_to) <= 40),
  seat_count integer CHECK (seat_count IS NULL OR seat_count BETWEEN 0 AND 100000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT schedule_exams_time_order CHECK (end_time > start_time)
);
COMMENT ON TABLE public.schedule_exams IS 'جداول الامتحانات: exam_type theoretical = امتحان نظري, applied = امتحان تطبيقي';
CREATE INDEX IF NOT EXISTS schedule_exams_scope_idx ON public.schedule_exams (dept_slug, year_index, exam_date, start_time);

DROP TRIGGER IF EXISTS schedule_exams_touch ON public.schedule_exams;
CREATE TRIGGER schedule_exams_touch BEFORE UPDATE ON public.schedule_exams
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.schedule_exams ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.schedule_exams FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.schedule_exams TO authenticated;

CREATE POLICY "Block guest sessions" ON public.schedule_exams AS RESTRICTIVE FOR ALL TO authenticated
  USING (((SELECT auth.jwt()) ->> 'is_anonymous')::boolean IS NOT TRUE)
  WITH CHECK (((SELECT auth.jwt()) ->> 'is_anonymous')::boolean IS NOT TRUE);
CREATE POLICY "Students view own schedule exams" ON public.schedule_exams FOR SELECT TO authenticated
  USING (
    (SELECT private.is_site_admin())
    OR (dept_slug = (SELECT private.my_department()) AND year_index::text = (SELECT private.my_study_year()))
  );
CREATE POLICY "Site admin inserts schedule exams" ON public.schedule_exams FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_site_admin()));
CREATE POLICY "Site admin updates schedule exams" ON public.schedule_exams FOR UPDATE TO authenticated
  USING ((SELECT private.is_site_admin())) WITH CHECK ((SELECT private.is_site_admin()));
CREATE POLICY "Site admin deletes schedule exams" ON public.schedule_exams FOR DELETE TO authenticated
  USING ((SELECT private.is_site_admin()));

ALTER PUBLICATION supabase_realtime ADD TABLE public.schedule_exams;

-- ---------------------------------------------------------------------------
-- «إضافة فيديو لغة الإشارة»: MP4 up to 200 MB (applied live as migration sign_videos_bucket_200mb).
-- The project-wide «Global file size limit» (Supabase Dashboard → Storage → Settings) must be
-- at least 200 MB too; on the Free plan it cannot exceed 50 MB.
-- ---------------------------------------------------------------------------
UPDATE storage.buckets SET file_size_limit = 209715200 WHERE id = 'sign-videos';

-- ===== Admin monitoring: «حالة نشر المحتوى» and «متابعة مشاهدة الفيديوهات» (migration admin_content_status_and_video_watching) =====
-- «حالة نشر المحتوى»: a real «تاريخ آخر تحديث» for news, library files and gallery pictures
-- (existing rows start from their creation date; every later edit updates it).
ALTER TABLE public.news_items ADD COLUMN IF NOT EXISTS updated_at timestamptz;
UPDATE public.news_items SET updated_at = created_at WHERE updated_at IS NULL;
ALTER TABLE public.news_items ALTER COLUMN updated_at SET DEFAULT now(), ALTER COLUMN updated_at SET NOT NULL;
DROP TRIGGER IF EXISTS news_items_touch ON public.news_items;
CREATE TRIGGER news_items_touch BEFORE UPDATE ON public.news_items FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.library_items ADD COLUMN IF NOT EXISTS updated_at timestamptz;
UPDATE public.library_items SET updated_at = created_at WHERE updated_at IS NULL;
ALTER TABLE public.library_items ALTER COLUMN updated_at SET DEFAULT now(), ALTER COLUMN updated_at SET NOT NULL;
DROP TRIGGER IF EXISTS library_items_touch ON public.library_items;
CREATE TRIGGER library_items_touch BEFORE UPDATE ON public.library_items FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.gallery_images ADD COLUMN IF NOT EXISTS updated_at timestamptz;
UPDATE public.gallery_images SET updated_at = created_at WHERE updated_at IS NULL;
ALTER TABLE public.gallery_images ALTER COLUMN updated_at SET DEFAULT now(), ALTER COLUMN updated_at SET NOT NULL;
DROP TRIGGER IF EXISTS gallery_images_touch ON public.gallery_images;
CREATE TRIGGER gallery_images_touch BEFORE UPDATE ON public.gallery_images FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- «متابعة مشاهدة الفيديوهات»: one row per time a signed-in student plays a site video, with the
-- seconds actually watched. Students write only through track_video_watch (their own rows, real
-- site videos, capped values); only the site admin reads, as totals.
CREATE TABLE IF NOT EXISTS public.video_watch_sessions (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  video_path text NOT NULL CHECK (char_length(video_path) BETWEEN 1 AND 500),
  watched_seconds integer NOT NULL DEFAULT 0 CHECK (watched_seconds BETWEEN 0 AND 21600),
  started_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS video_watch_sessions_video_idx ON public.video_watch_sessions (video_path);
CREATE INDEX IF NOT EXISTS video_watch_sessions_user_idx ON public.video_watch_sessions (user_id, video_path, started_at DESC);

ALTER TABLE public.video_watch_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.video_watch_sessions FROM anon, authenticated;
GRANT SELECT ON public.video_watch_sessions TO authenticated;
CREATE POLICY "Site admin reads video watching" ON public.video_watch_sessions FOR SELECT TO authenticated
  USING ((SELECT private.is_site_admin()));

CREATE OR REPLACE FUNCTION public.track_video_watch(p_session uuid, p_video_path text, p_seconds integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uid uuid := auth.uid();
  seconds integer := LEAST(GREATEST(COALESCE(p_seconds, 0), 0), 21600);
BEGIN
  IF uid IS NULL OR COALESCE((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN RETURN; END IF;
  -- The administrator's own previews are not students' watching.
  IF private.is_site_admin() THEN RETURN; END IF;
  IF p_session IS NULL OR NOT EXISTS (SELECT 1 FROM public.sign_videos v WHERE v.video_path = p_video_path) THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM public.video_watch_sessions s WHERE s.id = p_session) THEN
    UPDATE public.video_watch_sessions s
      SET watched_seconds = GREATEST(s.watched_seconds, seconds), updated_at = now()
      WHERE s.id = p_session AND s.user_id = uid AND s.video_path = p_video_path;
    RETURN;
  END IF;
  -- One new view at most every 10 seconds per student and video (no inflated counts).
  IF EXISTS (SELECT 1 FROM public.video_watch_sessions s WHERE s.user_id = uid AND s.video_path = p_video_path AND s.started_at > now() - interval '10 seconds') THEN
    RETURN;
  END IF;
  INSERT INTO public.video_watch_sessions (id, user_id, video_path, watched_seconds) VALUES (p_session, uid, p_video_path, seconds);
END;
$$;
REVOKE ALL ON FUNCTION public.track_video_watch(uuid, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.track_video_watch(uuid, text, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_video_watch_stats()
RETURNS TABLE (video_path text, students bigint, views bigint, total_seconds bigint, last_watched timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT private.is_site_admin() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
    SELECT s.video_path, count(DISTINCT s.user_id), count(*), COALESCE(sum(s.watched_seconds), 0)::bigint, max(s.updated_at)
    FROM public.video_watch_sessions s
    GROUP BY s.video_path;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_video_watch_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_video_watch_stats() TO authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE public.video_watch_sessions;

-- ===== Admin monitoring v2: real file availability, per-view details, re-watch = new view (migration admin_content_availability_and_watch_details) =====
-- «حالة المحتوى» v2: «متاح للطلاب» only when the real file exists in storage (and, for a video of a
-- lecture / exam / library subject, that lecture / exam / subject still exists). Admin only.
CREATE OR REPLACE FUNCTION public.admin_content_availability()
RETURNS TABLE (ref text, available boolean, reason text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT private.is_site_admin() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
    SELECT 'news:' || n.id::text, n.published, CASE WHEN n.published THEN '' ELSE 'مخفي عن الطلاب' END
    FROM public.news_items n
  UNION ALL
    SELECT 'library:' || l.id::text, f.ok,
      CASE WHEN l.file_path IS NULL THEN 'لم يُرفع الملف بعد' WHEN NOT f.ok THEN 'الملف غير موجود في التخزين' ELSE '' END
    FROM public.library_items l
    CROSS JOIN LATERAL (SELECT l.file_path IS NOT NULL AND EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'documents' AND o.name = l.file_path) AS ok) f
  UNION ALL
    SELECT 'gallery:' || g.id::text, f.ok, CASE WHEN f.ok THEN '' ELSE 'الصورة غير موجودة في التخزين' END
    FROM public.gallery_images g
    CROSS JOIN LATERAL (SELECT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'site-media' AND o.name = g.image_path) AS ok) f
  UNION ALL
    SELECT 'video:' || v.key, f.ok AND o.ok,
      CASE WHEN v.video_path IS NULL THEN 'لم يُرفع الفيديو بعد'
           WHEN NOT f.ok THEN 'ملف الفيديو غير موجود في التخزين'
           WHEN NOT o.ok THEN 'المحتوى المرتبط بالفيديو محذوف'
           ELSE '' END
    FROM public.sign_videos v
    CROSS JOIN LATERAL (SELECT v.video_path IS NOT NULL AND EXISTS (SELECT 1 FROM storage.objects s WHERE s.bucket_id = 'sign-videos' AND s.name = v.video_path) AS ok) f
    CROSS JOIN LATERAL (SELECT CASE
        WHEN v.key LIKE 'lecture-video:%' THEN EXISTS (SELECT 1 FROM public.schedule_lectures x WHERE x.id::text = substr(v.key, 15))
        WHEN v.key LIKE 'exam-video:%' THEN EXISTS (SELECT 1 FROM public.schedule_exams x WHERE x.id::text = substr(v.key, 12))
        WHEN v.key LIKE 'library-lecture-video:%' THEN EXISTS (SELECT 1 FROM public.library_items x WHERE x.id::text = substr(v.key, 23))
        WHEN v.key LIKE 'news-video:%' THEN EXISTS (SELECT 1 FROM public.news_items x WHERE x.id::text = substr(v.key, 12) AND x.published)
        ELSE true END AS ok) o;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_content_availability() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_content_availability() TO authenticated;

-- «متابعة مشاهدة الفيديوهات» v2: a new view each time a student really plays a video again
-- (the browser sends it only after real playback); duplicates within 3 seconds are ignored.
CREATE OR REPLACE FUNCTION public.track_video_watch(p_session uuid, p_video_path text, p_seconds integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uid uuid := auth.uid();
  seconds integer := LEAST(GREATEST(COALESCE(p_seconds, 0), 0), 21600);
BEGIN
  IF uid IS NULL OR COALESCE((auth.jwt() ->> 'is_anonymous')::boolean, false) THEN RETURN; END IF;
  -- The administrator's own previews are not students' watching.
  IF private.is_site_admin() THEN RETURN; END IF;
  IF p_session IS NULL OR NOT EXISTS (SELECT 1 FROM public.sign_videos v WHERE v.video_path = p_video_path) THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM public.video_watch_sessions s WHERE s.id = p_session) THEN
    UPDATE public.video_watch_sessions s
      SET watched_seconds = GREATEST(s.watched_seconds, seconds), updated_at = now()
      WHERE s.id = p_session AND s.user_id = uid AND s.video_path = p_video_path;
    RETURN;
  END IF;
  IF EXISTS (SELECT 1 FROM public.video_watch_sessions s WHERE s.user_id = uid AND s.video_path = p_video_path AND s.started_at > now() - interval '3 seconds') THEN
    RETURN;
  END IF;
  INSERT INTO public.video_watch_sessions (id, user_id, video_path, watched_seconds) VALUES (p_session, uid, p_video_path, seconds);
END;
$$;
REVOKE ALL ON FUNCTION public.track_video_watch(uuid, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.track_video_watch(uuid, text, integer) TO authenticated;

-- Each view of one video: student name, date, seconds watched (newest first). Admin only.
CREATE OR REPLACE FUNCTION public.admin_video_watch_details(p_video_path text)
RETURNS TABLE (id uuid, student_name text, student_email text, watched_at timestamptz, watched_seconds integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT private.is_site_admin() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
    SELECT s.id, NULLIF(trim(p.full_name), ''), COALESCE(p.email, u.email)::text, s.started_at, s.watched_seconds
    FROM public.video_watch_sessions s
    LEFT JOIN public.profiles p ON p.id = s.user_id
    LEFT JOIN auth.users u ON u.id = s.user_id
    WHERE s.video_path = p_video_path
    ORDER BY s.started_at DESC
    LIMIT 500;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_video_watch_details(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_video_watch_details(text) TO authenticated;

-- «حالة المحتوى» refreshes by itself when files or videos change.
ALTER PUBLICATION supabase_realtime ADD TABLE public.library_items, public.gallery_images, public.sign_videos;

-- ---------------------------------------------------------------------------
-- Migration: public_site_files_signed_links_and_webm
-- Site videos and pictures are served as short-lived signed storage links (works on any host,
-- including Vercel). The publishable key may read (and so sign) exactly the files that a public
-- row points at; library documents and complaint attachments stay private. Sign videos may be
-- MP4 or WEBM.
-- ---------------------------------------------------------------------------
CREATE POLICY "Public reads referenced site files" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (
    (bucket_id = 'sign-videos' AND EXISTS (SELECT 1 FROM public.sign_videos v WHERE v.video_path = objects.name))
    OR (bucket_id = 'site-media' AND (
      EXISTS (SELECT 1 FROM public.sign_videos v WHERE v.thumbnail_path = objects.name)
      OR EXISTS (SELECT 1 FROM public.gallery_images g WHERE g.image_path = objects.name)
      OR EXISTS (SELECT 1 FROM public.news_items n WHERE n.image_path = objects.name)
      OR EXISTS (SELECT 1 FROM public.site_content c WHERE c.value = objects.name)
    ))
  );

UPDATE storage.buckets SET allowed_mime_types = ARRAY['video/mp4', 'video/webm'] WHERE id = 'sign-videos';

-- Superseded (security fix applied in Lovable): the policy "Public reads referenced site files"
-- above was dropped, so visitors have no direct storage reads. The media route signs links with
-- SUPABASE_SERVICE_ROLE_KEY only; hosts other than Lovable (e.g. Vercel) must set that key.
-- DROP POLICY IF EXISTS "Public reads referenced site files" ON storage.objects;

-- ---------------------------------------------------------------------------
-- Migration: site_translations_cache
-- Shared cache of the site's machine translations («الترجمة»): each Arabic text is translated once
-- and reused for every visitor. Only the server (service role) reads and writes it.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.site_translations (
  target_lang text NOT NULL CHECK (target_lang IN ('en')),
  source_hash text NOT NULL,
  source text NOT NULL,
  translated text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (target_lang, source_hash)
);
ALTER TABLE public.site_translations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.site_translations FROM anon, authenticated;
