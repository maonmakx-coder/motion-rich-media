-- Add optional lesson metadata to sign-language tutorials without replacing existing media.
ALTER TABLE public.sign_videos
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS lesson text NOT NULL DEFAULT 'عام';
