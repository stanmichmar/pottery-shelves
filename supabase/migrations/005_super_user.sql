-- Set ceramics@asmbly.org as the initial super user
UPDATE auth.users
SET app_metadata = jsonb_set(COALESCE(app_metadata, '{}'), '{role}', '"super_user"')
WHERE email = 'ceramics@asmbly.org';
