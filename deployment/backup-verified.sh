#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
file=$(./backup-db.sh)
./check-restore.sh "$file"
touch "$file.verified"
dir=$(dirname "$file")
# Keep at least two verified generations even after a long outage.
mapfile -t copies < <(find "$dir" -maxdepth 1 -type f -name 'mirastros-*.dump.verified' -printf '%f\n' | sort -r)
for marker in "${copies[@]:2}"; do
  [[ "$marker" =~ ^mirastros-[0-9]{8}T[0-9]{6}Z-[a-zA-Z0-9]{8}\.dump\.verified$ ]] || continue
  if [[ -n $(find "$dir/$marker" -mtime +7 -print) ]]; then
    rm -f -- "$dir/${marker%.verified}" "$dir/$marker"
  fi
done
