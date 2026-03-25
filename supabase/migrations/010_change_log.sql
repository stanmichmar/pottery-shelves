CREATE TABLE IF NOT EXISTS change_log (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  action       TEXT        NOT NULL,
  actor        TEXT        NOT NULL DEFAULT 'system',
  slot_id      TEXT,
  member_name  TEXT,
  member_email TEXT,
  details      JSONB       NOT NULL DEFAULT '{}',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS change_log_created_at_idx ON change_log (created_at DESC);
