-- Add on_hold flag to shelves table
-- When true, the shelf is unavailable for member selection.
ALTER TABLE shelves
  ADD COLUMN IF NOT EXISTS on_hold BOOLEAN NOT NULL DEFAULT FALSE;
