BEGIN;
CREATE TABLE IF NOT EXISTS storage_assets (
 id uuid PRIMARY KEY,
 owner_id integer NOT NULL,
 byte_size integer NOT NULL CHECK (byte_size BETWEEN 1 AND 5242880),
 content_type text NOT NULL CHECK (content_type IN ('image/png','image/jpeg','image/webp')),
 expires_at timestamptz NOT NULL,
 uploaded_at timestamptz
);
COMMIT;
