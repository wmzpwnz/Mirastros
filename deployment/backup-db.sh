#!/usr/bin/env bash
# Run as the database maintenance role. Use libpq environment or peer auth.
set -euo pipefail
umask 077
dir="${BACKUP_DIR:-/var/backups/mirastros}"
db="${PGDATABASE:-mirastros}"
mkdir -p "$dir"
exec 9>"$dir/.backup.lock"
flock -n 9
tmp=$(mktemp "$dir/.partial.XXXXXXXX")
trap 'rm -f -- "$tmp"' EXIT
pg_dump --format=custom --no-owner --no-acl --dbname="$db" > "$tmp"
pg_restore --list "$tmp" >/dev/null
out="$dir/mirastros-$(date -u +%Y%m%dT%H%M%SZ)-${tmp##*.}.dump"
mv "$tmp" "$out"
echo "$out"
# Do not expire the previous generation until a newer restore has succeeded.
