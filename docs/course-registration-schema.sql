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
