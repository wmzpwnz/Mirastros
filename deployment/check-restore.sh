#!/usr/bin/env bash
set -euo pipefail
test -s "$1"
name="mira_restore_${BASHPID}_${RANDOM}"
createdb --template=template0 "$name"
trap 'dropdb "$name"' EXIT
pg_restore --exit-on-error --no-owner --no-acl --dbname="$name" "$1"
psql -X -v ON_ERROR_STOP=1 --dbname="$name" -c 'SELECT version_num FROM alembic_version; SELECT count(*) FROM users; SELECT count(*) FROM tarot_readings; SELECT count(*) FROM documents;'
