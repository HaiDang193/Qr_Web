ALTER TABLE "customer_profiles" ADD COLUMN "public_condition_id" text;
--> statement-breakpoint
-- Earlier versions created this catalog at request time. Keep its original contents.
CREATE SCHEMA IF NOT EXISTS app_storage;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS app_storage.medical_content (
  key TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
