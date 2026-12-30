#!/usr/bin/env bash
set -euo pipefail
test -s "$1"
name="mira_restore_${BASHPID}_${RANDOM}"
createdb --template=template0 "$name"
trap 'dropdb "$name"' EXIT
pg_restore --exit-on-error --no-owner --no-acl --dbname="$name" "$1"
psql -X -v ON_ERROR_STOP=1 --dbname="$name" <<'SQL'
DO $$
BEGIN
  IF (SELECT count(*) FROM alembic_version) <> 1 THEN
    RAISE EXCEPTION 'Missing or ambiguous migration state';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname='vector') THEN
    RAISE EXCEPTION 'Missing vector extension';
  END IF;
END $$;
SELECT version_num FROM alembic_version;
SELECT (SELECT count(*) FROM users) AS users,
       (SELECT count(*) FROM tarot_readings) AS readings,
       (SELECT count(*) FROM natal_charts) AS natal,
       (SELECT count(*) FROM journal_entries) AS journal,
       (SELECT count(*) FROM documents) AS sources,
       (SELECT count(*) FROM orders) AS orders;
SQL
