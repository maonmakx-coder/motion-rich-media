-- Editable sign-language learning library. Only the single site owner may mutate records/files.
CREATE TABLE IF NOT EXISTS public.sign_language_content (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 240),
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'عام',
  lesson text NOT NULL DEFAULT '',
  media_type text NOT NULL CHECK (media_type IN ('image','video','file')),
  media_path text,
  media_name text,
  sort_order integer NOT NULL DEFAULT 0,
  published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.sign_language_content ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public reads published sign language content" ON public.sign_language_content;
CREATE POLICY "Public reads published sign language content" ON public.sign_language_content FOR SELECT TO anon, authenticated USING (published OR private.is_site_admin());
DROP POLICY IF EXISTS "Site owner inserts sign language content" ON public.sign_language_content;
CREATE POLICY "Site owner inserts sign language content" ON public.sign_language_content FOR INSERT TO authenticated WITH CHECK (private.is_site_admin());
DROP POLICY IF EXISTS "Site owner updates sign language content" ON public.sign_language_content;
CREATE POLICY "Site owner updates sign language content" ON public.sign_language_content FOR UPDATE TO authenticated USING (private.is_site_admin()) WITH CHECK (private.is_site_admin());
DROP POLICY IF EXISTS "Site owner deletes sign language content" ON public.sign_language_content;
CREATE POLICY "Site owner deletes sign language content" ON public.sign_language_content FOR DELETE TO authenticated USING (private.is_site_admin());
CREATE INDEX IF NOT EXISTS sign_language_content_order_idx ON public.sign_language_content(sort_order, created_at);
