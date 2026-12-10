#!/usr/bin/env bash
# Rebuilds supabase/seed.sql from seed/*.json
set -euo pipefail
cd "$(dirname "$0")/.."
{
  cat seed/seed.sql
  for f in seed/*.json; do
    echo "select public.import_menu(\$json\$$(cat "$f")\$json\$::jsonb, true);"
  done
  echo "update public.restaurants set is_published = true where slug = 'on-the-rox';  -- menu visible; ordering stays off"
} > supabase/seed.sql
echo "wrote supabase/seed.sql"
