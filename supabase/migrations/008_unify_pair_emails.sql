-- For every active L+R adjacent pair, set the R assignment's email to match
-- the L assignment's email so the pair deduplicates to one member entry.
-- The L slot is used as canonical since it sorts first alphabetically.

UPDATE assignments r_row
SET member_email = l_row.member_email
FROM current_assignments l_row
WHERE
  r_row.vacated_at IS NULL
  AND r_row.slot_id ~ '\.R$'
  AND l_row.slot_id = regexp_replace(r_row.slot_id, '\.R$', '.L');
