-- Add day/date fields for weekly/monthly schedule granularity
-- Add export schedule settings

ALTER TABLE app_settings
  ADD COLUMN IF NOT EXISTS audit_day_of_week   TEXT     NOT NULL DEFAULT 'monday',
  ADD COLUMN IF NOT EXISTS audit_day_of_month  INTEGER  NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS export_auto_email   BOOLEAN  NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS export_recipients   JSONB    NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS export_frequency    TEXT     NOT NULL DEFAULT 'weekly',
  ADD COLUMN IF NOT EXISTS export_day_of_week  TEXT     NOT NULL DEFAULT 'monday',
  ADD COLUMN IF NOT EXISTS export_day_of_month INTEGER  NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS last_export_at      TIMESTAMPTZ;
