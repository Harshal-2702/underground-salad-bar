-- Production setup for menu-item photo uploads.
-- Run only after approval in the Supabase project used by Kitchen Admin:
-- https://supabase.com/dashboard/project/ghtqfsvghlhxamtwakjo/storage/buckets
-- Public downloads are required for customer pages. Uploads are restricted
-- to the two existing Kitchen OS owner accounts and supported image formats.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('menu-images', 'menu-images', TRUE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Underground kitchen staff upload menu images" ON storage.objects;
CREATE POLICY "Underground kitchen staff upload menu images"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'menu-images'
  AND (auth.jwt() ->> 'email') IN ('27harshal@gmail.com', 'harshalkalunkhe27@gmail.com')
);
