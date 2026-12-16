-- Menu image storage setup. Public reads are intentional for customer menu display.
-- Uploads are restricted by authenticated user ID to the two existing Kitchen OS owner accounts.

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
  AND (SELECT auth.uid()) IN (
    '90548919-0781-481c-91b5-5f61b90f2385'::uuid,
    '7ecc8a31-66fd-4021-972c-ae443eb288e3'::uuid
  )
);
