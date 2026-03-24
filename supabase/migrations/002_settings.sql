-- App-wide settings (singleton row, id always = 1)
CREATE TABLE IF NOT EXISTS app_settings (
  id                 INTEGER PRIMARY KEY DEFAULT 1,
  email_from         TEXT        NOT NULL DEFAULT 'shelves@yourstudio.org',
  audit_auto_email   BOOLEAN     NOT NULL DEFAULT false,
  audit_recipients   JSONB       NOT NULL DEFAULT '[]',
  audit_auto_run     BOOLEAN     NOT NULL DEFAULT false,
  audit_frequency    TEXT        NOT NULL DEFAULT 'weekly',
  last_audit_at      TIMESTAMPTZ,
  CONSTRAINT single_row CHECK (id = 1)
);

-- Seed the single settings row if not already present
INSERT INTO app_settings (id) VALUES (1) ON CONFLICT DO NOTHING;
