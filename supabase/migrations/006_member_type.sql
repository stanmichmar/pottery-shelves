-- Add member_type column to assignments table
-- Tracks whether a member has a standard, volunteer, or comped membership shelf.
ALTER TABLE assignments
  ADD COLUMN IF NOT EXISTS member_type TEXT NOT NULL DEFAULT 'standard'
    CHECK (member_type IN ('standard', 'volunteer', 'comped'));
