
-- Roles
CREATE TYPE public.app_role AS ENUM ('admin', 'user');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT, INSERT, DELETE ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE POLICY "Read own roles or admin reads all" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin grants roles" ON public.user_roles FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin removes roles" ON public.user_roles FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- updated_at helper
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

-- Profiles
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  email text,
  department text,
  study_year text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own profile or admin" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Insert own profile" ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());
CREATE POLICY "Update own profile" ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE TRIGGER profiles_touch BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', ''), NEW.email)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Complaints & suggestions
CREATE TABLE public.complaints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL DEFAULT 'complaint' CHECK (kind IN ('complaint', 'suggestion')),
  subject text NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 200),
  details text NOT NULL CHECK (char_length(details) BETWEEN 1 AND 5000),
  attachments text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_review', 'resolved')),
  admin_reply text,
  replied_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.complaints TO authenticated;
GRANT ALL ON public.complaints TO service_role;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Student reads own, admin reads all" ON public.complaints FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Student submits own" ON public.complaints FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());
CREATE POLICY "Admin updates" ON public.complaints FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin deletes" ON public.complaints FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER complaints_touch BEFORE UPDATE ON public.complaints FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

CREATE OR REPLACE FUNCTION public.complaints_force_defaults()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    NEW.status := 'new';
    NEW.admin_reply := NULL;
    NEW.replied_at := NULL;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER complaints_defaults BEFORE INSERT ON public.complaints FOR EACH ROW EXECUTE FUNCTION public.complaints_force_defaults();

-- Sign-language video slots
CREATE TABLE public.sign_videos (
  key text PRIMARY KEY CHECK (char_length(key) BETWEEN 1 AND 300),
  label text NOT NULL DEFAULT '',
  page text NOT NULL DEFAULT '',
  video_path text,
  file_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.sign_videos TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.sign_videos TO authenticated;
GRANT ALL ON public.sign_videos TO service_role;
ALTER TABLE public.sign_videos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Everyone views sign videos" ON public.sign_videos FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admin inserts sign videos" ON public.sign_videos FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin updates sign videos" ON public.sign_videos FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin deletes sign videos" ON public.sign_videos FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER sign_videos_touch BEFORE UPDATE ON public.sign_videos FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Editable page text / image overrides
CREATE TABLE public.site_content (
  key text PRIMARY KEY CHECK (char_length(key) BETWEEN 1 AND 300),
  kind text NOT NULL DEFAULT 'text' CHECK (kind IN ('text', 'image')),
  value text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.site_content TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_content TO authenticated;
GRANT ALL ON public.site_content TO service_role;
ALTER TABLE public.site_content ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Everyone views content" ON public.site_content FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admin inserts content" ON public.site_content FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin updates content" ON public.site_content FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin deletes content" ON public.site_content FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER site_content_touch BEFORE UPDATE ON public.site_content FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Gallery
CREATE TABLE public.gallery_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  image_path text NOT NULL,
  caption text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'campus',
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.gallery_images TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.gallery_images TO authenticated;
GRANT ALL ON public.gallery_images TO service_role;
ALTER TABLE public.gallery_images ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Everyone views gallery" ON public.gallery_images FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admin inserts gallery" ON public.gallery_images FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin updates gallery" ON public.gallery_images FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin deletes gallery" ON public.gallery_images FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- News
CREATE TABLE public.news_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  tag text NOT NULL DEFAULT 'عام',
  published_on date NOT NULL DEFAULT current_date,
  urgent boolean NOT NULL DEFAULT false,
  image_path text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.news_items TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.news_items TO authenticated;
GRANT ALL ON public.news_items TO service_role;
ALTER TABLE public.news_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Everyone views news" ON public.news_items FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admin inserts news" ON public.news_items FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin updates news" ON public.news_items FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin deletes news" ON public.news_items FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

INSERT INTO public.news_items (title, body, tag, published_on, urgent) VALUES
 ('بدء التسجيل الإلكتروني لطلاب الفرقة الأولى', 'يرجى من الطلاب الجدد متابعة دليل الطالب الجديد لاستكمال خطوات التسجيل.', 'شؤون الطلاب', '2026-11-10', true),
 ('معرض الفنون السنوي لقسم التربية الفنية', 'يقام المعرض في بهو الكلية ويضم أعمال الطلاب في الرسم والخزف والنحت.', 'فعاليات', '2026-11-05', false),
 ('ورشة إنتاج الفيديو التعليمي', 'ورشة عملية لطلاب الفرقتين الثالثة والرابعة في معمل الوسائط المتعددة.', 'تكنولوجيا التعليم', '2026-10-28', false),
 ('إعلان مواعيد امتحانات منتصف الفصل', 'تُنشر الجداول التفصيلية بصفحة الجداول الدراسية فور اعتمادها.', 'امتحانات', '2026-10-20', true),
 ('حفل الكلية الموسيقي', 'يقدم طلاب قسم التربية الموسيقية حفلاً بمسرح الكلية.', 'فعاليات', '2026-10-12', false);

-- Schedule files (lectures / exams)
CREATE TABLE public.schedule_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dept_slug text NOT NULL,
  year_index int NOT NULL CHECK (year_index BETWEEN 0 AND 3),
  kind text NOT NULL CHECK (kind IN ('lectures', 'exams')),
  file_path text NOT NULL,
  file_name text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (dept_slug, year_index, kind)
);
GRANT SELECT ON public.schedule_files TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.schedule_files TO authenticated;
GRANT ALL ON public.schedule_files TO service_role;
ALTER TABLE public.schedule_files ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Everyone views schedules" ON public.schedule_files FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admin inserts schedules" ON public.schedule_files FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin updates schedules" ON public.schedule_files FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin deletes schedules" ON public.schedule_files FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER schedule_files_touch BEFORE UPDATE ON public.schedule_files FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Library
CREATE TABLE public.library_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  dept text NOT NULL,
  study_year text NOT NULL,
  item_type text NOT NULL DEFAULT 'محاضرة',
  format text NOT NULL DEFAULT 'PDF',
  file_path text,
  file_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.library_items TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.library_items TO authenticated;
GRANT ALL ON public.library_items TO service_role;
ALTER TABLE public.library_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Everyone views library" ON public.library_items FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admin inserts library" ON public.library_items FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin updates library" ON public.library_items FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin deletes library" ON public.library_items FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

INSERT INTO public.library_items (title, dept, study_year, item_type, format) VALUES
 ('مدخل تكنولوجيا التعليم – المحاضرة الأولى', 'تكنولوجيا التعليم', 'الفرقة الأولى', 'محاضرة', 'PDF'),
 ('ملخص الوسائط المتعددة', 'تكنولوجيا التعليم', 'الفرقة الثانية', 'ملخص', 'PDF'),
 ('أسس التصميم – مرجع مصور', 'التربية الفنية', 'الفرقة الأولى', 'مرجع', 'PDF'),
 ('تاريخ التربية الفنية ونظرياتها', 'التربية الفنية', 'الفرقة الثالثة', 'محاضرة', 'Word'),
 ('أسس التغذية – ملخص الفصل الأول', 'الاقتصاد المنزلي', 'الفرقة الأولى', 'ملخص', 'PDF'),
 ('صولفيج وإيقاع حركي – تمارين', 'التربية الموسيقية', 'الفرقة الثانية', 'محاضرة', 'PDF'),
 ('علم نفس النمو', 'العلوم التربوية والنفسية', 'الفرقة الثانية', 'مرجع', 'PDF'),
 ('تاريخ وتطور الأزياء', 'الاقتصاد المنزلي', 'الفرقة الثالثة', 'محاضرة', 'Word');

-- Page visits (stats)
CREATE TABLE public.page_views (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  path text NOT NULL CHECK (char_length(path) BETWEEN 1 AND 300),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.page_views TO anon;
GRANT SELECT, INSERT ON public.page_views TO authenticated;
GRANT ALL ON public.page_views TO service_role;
ALTER TABLE public.page_views ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone records a visit" ON public.page_views FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Admin reads visits" ON public.page_views FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Admin login attempts (server only)
CREATE TABLE public.admin_login_attempts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ip text NOT NULL DEFAULT '',
  success boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_login_attempts TO service_role;
ALTER TABLE public.admin_login_attempts ENABLE ROW LEVEL SECURITY;

-- Storage rules
CREATE POLICY "Admin uploads site files" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id IN ('sign-videos', 'site-media', 'documents') AND public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin updates site files" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id IN ('sign-videos', 'site-media', 'documents') AND public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin deletes site files" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id IN ('sign-videos', 'site-media', 'documents', 'complaint-attachments') AND public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin lists site files" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id IN ('sign-videos', 'site-media', 'documents') AND public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Student uploads own complaint photos" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'complaint-attachments' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Student reads own complaint photos, admin all" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'complaint-attachments' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.has_role(auth.uid(), 'admin')));
