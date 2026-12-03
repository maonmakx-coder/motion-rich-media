GRANT SELECT ON public.course_catalog TO anon;
CREATE POLICY "Visitors read course list" ON public.course_catalog FOR SELECT TO anon USING (true);