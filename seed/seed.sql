-- Run once after migrations (Supabase SQL editor or `psql -f`). Loads seed/on-the-rox.json.
-- The JSON is inlined below by scripts/build-seed.sh — edit the JSON, not this file.
insert into public.app_config (key, value) values
  ('storage_public_base', 'https://eboslsnwkjdvfkxhbtke.supabase.co/storage/v1/object/public')
on conflict (key) do update set value = excluded.value;
