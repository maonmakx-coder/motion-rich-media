-- Ensure the private storage buckets referenced by the application exist.
-- Public delivery is handled by the server media route; all buckets remain private.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('sign-videos', 'sign-videos', false, 52428800, ARRAY['video/mp4']),
  ('site-media', 'site-media', false, 20971520, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('documents', 'documents', false, 52428800, ARRAY['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']),
  ('complaint-attachments', 'complaint-attachments', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;
