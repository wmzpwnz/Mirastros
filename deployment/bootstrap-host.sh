#!/usr/bin/env bash
# Ubuntu 24.04, local PostgreSQL 16 and Redis. Only for a dedicated fresh host.
set -euo pipefail
cd "$(dirname "$0")"
[[ $EUID = 0 && -s /srv/mirastros/shared/backend.env ]]
source /etc/os-release
[[ $ID = ubuntu && $VERSION_ID = 24.04 ]]
apt-get update
apt-get install -y python3-venv python3-dev build-essential postgresql-16 postgresql-16-pgvector redis-server nginx curl
systemctl enable --now redis-server postgresql
id mirastros &>/dev/null || useradd --system --create-home --shell /usr/sbin/nologin mirastros
install -d -m 755 /srv/mirastros/{releases,shared} /usr/local/lib/mirastros
chmod 600 /srv/mirastros/shared/backend.env
chown root:root /srv/mirastros/shared/backend.env
install -d -o postgres -g postgres -m 700 /var/backups/mirastros
install -m 755 diagnose.sh receive-release.sh prune-releases.py backup-{db,verified}.sh check-restore.sh /usr/local/lib/mirastros/
install -m 644 systemd/mirastros-{api.service,web.service,backup.service,backup.timer} /etc/systemd/system/
systemctl daemon-reload
systemctl enable mirastros-api mirastros-web
if ! runuser -u postgres -- psql -Atc "SELECT 1 FROM pg_roles WHERE rolname='mirastros'" | grep -qx 1; then
  runuser -u postgres -- createuser mirastros
fi
if ! runuser -u postgres -- psql -Atc "SELECT 1 FROM pg_database WHERE datname='mirastros'" | grep -qx 1; then
  runuser -u postgres -- createdb -O mirastros mirastros
fi
runuser -u postgres -- psql -d mirastros -v ON_ERROR_STOP=1 -c 'CREATE EXTENSION IF NOT EXISTS vector'
