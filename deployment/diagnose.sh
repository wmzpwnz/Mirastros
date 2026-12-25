#!/usr/bin/env bash
set -u
set +e
echo '--- UTC / uptime / storage ---'
date -u
uptime
df -h /
free -h
echo '--- active release ---'
readlink -f /srv/mirastros/current
echo '--- service state ---'
for service in nginx mirastros-api mirastros-web; do
  printf '%s: ' "$service"
  systemctl show "$service" -p ActiveState -p SubState -p ExecMainStatus --value | paste -sd ' ' -
done
echo '--- listening ports ---'
ss -ltn | awk 'NR == 1 || /:80[[:space:]]|:443[[:space:]]|:3000[[:space:]]|:8000[[:space:]]/'
echo '--- local API / web / reverse proxy checks ---'
for item in \
  'API readiness|http://127.0.0.1:8000/health/readiness' \
  'Web app|http://127.0.0.1:3000/auth/login' \
  'Nginx HTTP|http://127.0.0.1/' \
  'Nginx HTTPS|https://vertigostra.ru/'; do
  label=${item%%|*}
  url=${item#*|}
  printf '%s: ' "$label"
  curl -sS -o /dev/null -w 'HTTP %{http_code}, connect %{time_connect}s, total %{time_total}s\n' --connect-timeout 3 --max-time 6 --resolve vertigostra.ru:443:127.0.0.1 -H 'Host: vertigostra.ru' "$url" || true
done
