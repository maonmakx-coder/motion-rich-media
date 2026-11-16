-- Signed-in students may read published news; the site manager may also read hidden drafts.
DROP POLICY IF EXISTS "Site admin reads all news" ON public.news_items;
CREATE POLICY "Site admin reads all news"
  ON public.news_items FOR SELECT TO authenticated
  USING (published = true OR private.is_site_admin());
