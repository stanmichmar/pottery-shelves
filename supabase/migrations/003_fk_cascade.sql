-- Allow unit letter renames to cascade through to assignments
ALTER TABLE assignments DROP CONSTRAINT assignments_slot_id_fkey;
ALTER TABLE assignments ADD CONSTRAINT assignments_slot_id_fkey
  FOREIGN KEY (slot_id) REFERENCES shelves(slot_id) ON UPDATE CASCADE ON DELETE CASCADE;
