ALTER TABLE users ADD COLUMN IF NOT EXISTS username CITEXT UNIQUE;

UPDATE users
SET username = split_part(email::text, '@', 1)
WHERE username IS NULL;
