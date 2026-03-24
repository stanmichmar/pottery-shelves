-- Run this in the Supabase SQL editor after the initial schema.sql
ALTER TABLE assignments
  ADD COLUMN IF NOT EXISTS neon_membership_status TEXT DEFAULT NULL;
