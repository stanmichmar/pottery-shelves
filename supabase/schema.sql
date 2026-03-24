-- Shelves: the physical shelf slots
CREATE TABLE shelves (
  slot_id     TEXT PRIMARY KEY,           -- e.g. "A.1.L"
  unit        TEXT NOT NULL,              -- e.g. "A"
  type        TEXT NOT NULL               -- 'half' | 'full'
                CHECK (type IN ('half', 'full')),
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- All assignments, past and present (full audit log)
CREATE TABLE assignments (
  id               UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  slot_id          TEXT NOT NULL REFERENCES shelves(slot_id),
  member_name      TEXT NOT NULL,
  member_email     TEXT NOT NULL,
  phone_last4      TEXT NOT NULL,
  neon_account_id  TEXT,                  -- from Neon CRM lookup
  claimed_at       TIMESTAMPTZ DEFAULT NOW(),
  vacated_at       TIMESTAMPTZ,
  vacated_by       TEXT                   -- 'member' | 'admin' | 'system'
);

-- Convenience view: one row per currently occupied slot
CREATE VIEW current_assignments AS
SELECT DISTINCT ON (slot_id) *
FROM assignments
WHERE vacated_at IS NULL
ORDER BY slot_id, claimed_at DESC;

-- Index for fast lookups by slot and email
CREATE INDEX idx_assignments_slot    ON assignments(slot_id);
CREATE INDEX idx_assignments_email   ON assignments(member_email);
CREATE INDEX idx_assignments_vacated ON assignments(vacated_at) WHERE vacated_at IS NULL;
