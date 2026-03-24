-- Add unit type (member vs ops) and a custom label to each shelf
ALTER TABLE shelves
  ADD COLUMN IF NOT EXISTS unit_type TEXT NOT NULL DEFAULT 'member'
    CHECK (unit_type IN ('member', 'ops')),
  ADD COLUMN IF NOT EXISTS label TEXT;
